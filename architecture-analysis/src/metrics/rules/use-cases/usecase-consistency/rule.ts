import fs from 'node:fs';
import ts from 'typescript';
import { red, yellow } from 'kleur/colors';
import type { ClocResult } from '../../../Types';
import { printTable, type TableColumn } from '../../../../utils/PrintTable';
import { recordArchitectureFindings } from '../../../../utils/ArchitectureFindings';
import { formatRuleSuccess } from '../../../../utils/Utils';
import { ADR, withAdr } from '../../../adr-labels';

export type UseCaseFinding = {
	file: string;
	line: number;
	rule: string;
	details: string;
};

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
	return (
		ts.canHaveModifiers(node) &&
		(ts.getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false)
	);
}

function isInfrastructureImport(specifier: string): boolean {
	return (
		/^(?:@prisma\/|@prisma\/client(?:\/|$)|@Prisma(?:Client|Generated|ErrorHandler)(?:\/|$)|@Prisma\/|elysia(?:$|[-/])|@elysiajs\/)/i.test(
			specifier,
		) ||
		/(?:^|\/)(?:infra|adapters)(?:\/|$)/i.test(specifier) ||
		/(?:^|\/)generic-subdomains\/persistance(?:\/|$)/i.test(specifier) ||
		/^@GenericSubdomains\/persistance(?:\/|$)/i.test(specifier) ||
		/^@SharedKernel\/infra(?:\/|$)/i.test(specifier)
	);
}

function callName(expression: ts.Expression): string | undefined {
	if (ts.isIdentifier(expression)) return expression.text;
	if (ts.isPropertyAccessExpression(expression))
		return callName(expression.expression);
	if (ts.isCallExpression(expression)) return callName(expression.expression);
	return undefined;
}

export function hasBehaviorTest(source: string): boolean {
	const tree = ts.createSourceFile(
		'execute.test.ts',
		source,
		ts.ScriptTarget.Latest,
		true,
	);
	let suite = false;
	let testWithAssertion = false;
	function containsAssertion(node: ts.Node): boolean {
		if (ts.isCallExpression(node) && callName(node.expression) === 'expect')
			return true;
		return ts.forEachChild(node, containsAssertion) ?? false;
	}
	function visit(node: ts.Node): void {
		if (ts.isCallExpression(node)) {
			const name = callName(node.expression);
			if (name === 'describe') suite = true;
			const expression = node.expression.getText(tree);
			const callback = node.arguments[node.arguments.length - 1];
			if (
				(name === 'it' || name === 'test') &&
				!/(?:^|\.)(?:skip|todo|only)(?:\.|$)/.test(expression) &&
				callback &&
				(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
				containsAssertion(callback)
			)
				testWithAssertion = true;
		}
		ts.forEachChild(node, visit);
	}
	visit(tree);
	return suite && testWithAssertion;
}

type AddFinding = (node: ts.Node, rule: string, details: string) => void;

export function analyzeUseCaseSource(
	file: string,
	source: string,
): UseCaseFinding[] {
	const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
	const findings: UseCaseFinding[] = [];
	function add(node: ts.Node, rule: string, details: string): void {
		findings.push({
			file,
			line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
			rule,
			details,
		});
	}
	checkImportsAndErrors(tree, add);
	if (file.endsWith('/execute.ts')) checkFactoryExports(tree, add);
	return findings;
}

function checkImportsAndErrors(tree: ts.SourceFile, add: AddFinding): void {
	function visit(node: ts.Node): void {
		if (
			tree.fileName.includes('/interactions/use-cases/commands/') &&
			ts.isExpressionStatement(node) &&
			ts.isAwaitExpression(node.expression) &&
			ts.isCallExpression(node.expression.expression) &&
			ts.isPropertyAccessExpression(node.expression.expression.expression) &&
			ts.isIdentifier(node.expression.expression.expression.expression) &&
			node.expression.expression.expression.expression.text ===
				'commandsRepository'
		)
			add(
				node,
				'require-interaction-command-result',
				'Check the command result before returning or publishing an event.',
			);
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier) &&
			isInfrastructureImport(node.moduleSpecifier.text)
		) {
			add(
				node,
				'no-direct-infrastructure-in-usecases',
				`Import from ${node.moduleSpecifier.text}.`,
			);
		}
		if (
			ts.isCallExpression(node) &&
			(node.expression.kind === ts.SyntaxKind.ImportKeyword ||
				callName(node.expression) === 'require') &&
			node.arguments[0] &&
			ts.isStringLiteral(node.arguments[0]) &&
			isInfrastructureImport(node.arguments[0].text)
		) {
			add(
				node,
				'no-direct-infrastructure-in-usecases',
				`Import from ${node.arguments[0].text}.`,
			);
		}
		if (
			ts.isThrowStatement(node) &&
			node.expression &&
			(ts.isNewExpression(node.expression) ||
				ts.isCallExpression(node.expression)) &&
			ts.isIdentifier(node.expression.expression) &&
			node.expression.expression.text === 'Error'
		) {
			add(
				node,
				'no-generic-errors-in-usecases',
				'Use an appropriate domain error instead of Error.',
			);
		}
		ts.forEachChild(node, visit);
	}
	visit(tree);
}

function checkFactoryExports(tree: ts.SourceFile, add: AddFinding): void {
	let factories = 0;
	function checkFactory(node: ts.Node, fn: ts.FunctionLikeDeclaration): void {
		factories++;
		const body = fn.body;
		const returns =
			body && ts.isBlock(body)
				? body.statements
						.filter(ts.isReturnStatement)
						.map((statement) => statement.expression)
				: body
					? [body]
					: [];
		const returned = returns[0];
		if (
			returns.length !== 1 ||
			!returned ||
			!(ts.isFunctionExpression(returned) || ts.isArrowFunction(returned))
		) {
			add(
				node,
				'validate-usecase-return-shape',
				'Factory must return one callable function directly.',
			);
		}
	}
	for (const statement of tree.statements) {
		if (ts.isExportAssignment(statement) || ts.isExportDeclaration(statement)) {
			add(
				statement,
				'no-unexpected-usecase-exports',
				'Export factories directly by name.',
			);
			continue;
		}
		if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword)) continue;
		if (
			ts.isFunctionDeclaration(statement) &&
			statement.name?.text.endsWith('Factory') &&
			!hasModifier(statement, ts.SyntaxKind.DefaultKeyword)
		) {
			checkFactory(statement, statement);
			continue;
		}
		if (
			ts.isVariableStatement(statement) &&
			statement.declarationList.declarations.length === 1
		) {
			const declaration = statement.declarationList.declarations[0];
			const initializer = declaration?.initializer;
			if (
				declaration &&
				ts.isIdentifier(declaration.name) &&
				declaration.name.text.endsWith('Factory') &&
				initializer &&
				(ts.isArrowFunction(initializer) ||
					ts.isFunctionExpression(initializer))
			) {
				checkFactory(statement, initializer);
				continue;
			}
		}
		add(
			statement,
			'no-unexpected-usecase-exports',
			'Only named factory functions may be exported.',
		);
	}
	if (factories === 0) {
		add(
			tree,
			'require-usecase-factory',
			'Expected at least one exported named factory.',
		);
	}
}

export function checkUseCaseConsistency(cloc: ClocResult): UseCaseFinding[] {
	const findings: UseCaseFinding[] = [];
	for (const [rawPath, info] of Object.entries(cloc)) {
		if (!('code' in info)) continue;
		const file = rawPath.replace(/\\/g, '/');
		if (
			!/^src\/(?:domains|generic-subdomains)\/[^/]+\/use-cases\/.+\.ts$/.test(
				file,
			) ||
			/\/(?:test-helpers)\/|\.(?:test|spec)\.ts$|\/(?:index|Index)\.ts$/.test(
				file,
			)
		)
			continue;
		findings.push(...analyzeUseCaseSource(file, fs.readFileSync(file, 'utf8')));
		if (file.endsWith('/execute.ts')) {
			const testFile = file.replace(/execute\.ts$/, 'execute.test.ts');
			if (
				fs.existsSync(testFile) &&
				!hasBehaviorTest(fs.readFileSync(testFile, 'utf8'))
			) {
				findings.push({
					file: testFile,
					line: 1,
					rule: 'validate-usecase-test-structure',
					details: 'Expected describe, it/test and expect calls.',
				});
			}
		}
	}
	return findings.sort(
		(a, b) =>
			a.file.localeCompare(b.file) ||
			a.line - b.line ||
			a.rule.localeCompare(b.rule),
	);
}

export function printUseCaseConsistency(cloc: ClocResult): void {
	const findings = checkUseCaseConsistency(cloc);
	for (const finding of findings) {
		recordArchitectureFindings(finding.rule, [finding]);
	}
	if (!findings.length) {
		console.log(
			formatRuleSuccess(
				'Use-case content follows conventions',
				ADR.useCaseFactorySignature,
			),
		);
		return;
	}
	const columns: TableColumn<UseCaseFinding>[] = [
		{
			header: 'FILE',
			width: 70,
			render: (f) => ({ text: `${f.file}:${f.line}`, color: red }),
		},
		{
			header: 'RULE',
			width: 38,
			render: (f) => ({ text: f.rule, color: yellow }),
		},
		{ header: 'DETAILS', width: 45, render: (f) => ({ text: f.details }) },
	];
	printTable(
		withAdr('Use-case content violations', ADR.useCaseFactorySignature),
		columns,
		findings,
	);
}
