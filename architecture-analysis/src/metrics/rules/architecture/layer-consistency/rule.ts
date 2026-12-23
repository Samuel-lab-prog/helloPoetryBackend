import fs from 'node:fs';
import ts from 'typescript';
import type { ClocResult } from '../../../Types';
import { recordArchitectureFindings } from '../../../../utils/ArchitectureFindings';

export type LayerFinding = {
	file: string;
	line: number;
	rule: string;
	details: string;
};

function moduleName(node: ts.Node): string | undefined {
	if (
		(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
		node.moduleSpecifier &&
		ts.isStringLiteral(node.moduleSpecifier)
	)
		return node.moduleSpecifier.text;
	if (
		ts.isCallExpression(node) &&
		(node.expression.kind === ts.SyntaxKind.ImportKeyword ||
			(ts.isIdentifier(node.expression) &&
				node.expression.text === 'require')) &&
		node.arguments[0] &&
		ts.isStringLiteral(node.arguments[0])
	)
		return node.arguments[0].text;
	return undefined;
}

function isPrismaModule(name: string): boolean {
	return /^(?:@prisma\/|@Prisma(?:\/|Client|Generated|ErrorHandler)|.*\/prisma\/|.*\/PrismaClient(?:$|\/))/i.test(
		name,
	);
}

function isConcreteInfrastructure(name: string): boolean {
	return (
		isPrismaModule(name) ||
		/(?:^|\/)infra(?:\/|$)|^@SharedKernel\/infra(?:\/|$)/i.test(name)
	);
}

function hasExport(node: ts.Node): boolean {
	return (
		ts.canHaveModifiers(node) &&
		(ts
			.getModifiers(node)
			?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ??
			false)
	);
}

function repositoryType(type: ts.TypeNode | undefined): string | undefined {
	return type && ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName)
		? type.typeName.text
		: undefined;
}

type AddFinding = (node: ts.Node, rule: string, details: string) => void;

function checkImport(node: ts.Node, file: string, add: AddFinding): void {
	const name = moduleName(node);
	if (!name) return;
	if (
		/\/ports\/[^/]+\.ts$/.test(file) &&
		(isConcreteInfrastructure(name) ||
			/^(?:elysia(?:$|[-/])|@elysiajs\/)/i.test(name))
	)
		add(node, 'no-framework-dependencies-in-ports', `Port imports ${name}.`);
	if (/\/adapters\/[^/]+\.ts$/.test(file)) {
		if (isConcreteInfrastructure(name))
			add(node, 'no-infrastructure-in-adapters', `Adapter imports ${name}.`);
		if (/(?:^|\/)use-cases(?:\/|$)/.test(name))
			add(
				node,
				'no-usecase-assembly-in-adapters',
				`Adapter imports ${name}. Assemble use cases in composition.`,
			);
	}
	if (
		file.endsWith('/Composition.ts') &&
		isPrismaModule(name) &&
		/(?:PrismaClient|@prisma\/client|@Prisma\/PrismaClient)/i.test(name)
	)
		add(
			node,
			'no-database-client-in-composition',
			`Composition imports ${name}.`,
		);
}

function prismaImports(tree: ts.SourceFile): Set<string> {
	const names = new Set<string>();
	for (const statement of tree.statements) {
		if (!ts.isImportDeclaration(statement)) continue;
		const name = moduleName(statement);
		if (!name || !isPrismaModule(name)) continue;
		const bindings = statement.importClause?.namedBindings;
		if (bindings && ts.isNamedImports(bindings))
			for (const element of bindings.elements)
				if ((element.propertyName ?? element.name).text === 'prisma')
					names.add(element.name.text);
		if (statement.importClause?.name)
			names.add(statement.importClause.name.text);
	}
	return names;
}

function checkQueryCall(
	node: ts.Node,
	clients: Set<string>,
	transactions: Set<string>,
	add: AddFinding,
): void {
	if (
		ts.isTaggedTemplateExpression(node) &&
		ts.isPropertyAccessExpression(node.tag) &&
		ts.isIdentifier(node.tag.expression) &&
		clients.has(node.tag.expression.text) &&
		/^\$executeRaw(?:Unsafe)?$/.test(node.tag.name.text)
	)
		add(
			node,
			'no-writes-in-query-repositories',
			'Raw database mutation in a query repository.',
		);
	if (
		!ts.isCallExpression(node) ||
		!ts.isPropertyAccessExpression(node.expression)
	)
		return;
	const method = node.expression.name.text;
	const receiver = node.expression.expression;
	if (
		method === '$transaction' &&
		ts.isIdentifier(receiver) &&
		clients.has(receiver.text)
	) {
		const callback = node.arguments[0];
		if (
			callback &&
			(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
		) {
			const parameter = callback.parameters[0];
			if (parameter && ts.isIdentifier(parameter.name))
				transactions.add(parameter.name.text);
		}
	}
	if (
		!/^(?:create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany|\$executeRaw|\$executeRawUnsafe)$/.test(
			method,
		)
	)
		return;
	const root = ts.isPropertyAccessExpression(receiver)
		? receiver.expression
		: receiver;
	if (
		ts.isIdentifier(root) &&
		(clients.has(root.text) || transactions.has(root.text))
	)
		add(
			node,
			'no-writes-in-query-repositories',
			`Database mutation ${method} in a query repository.`,
		);
}

function checkRepositoryExports(tree: ts.SourceFile, add: AddFinding): void {
	for (const statement of tree.statements) {
		if (!ts.isVariableStatement(statement) || !hasExport(statement)) continue;
		for (const declaration of statement.declarationList.declarations) {
			if (
				!ts.isIdentifier(declaration.name) ||
				!declaration.name.text.endsWith('Repository')
			)
				continue;
			const initializer = declaration.initializer;
			const type =
				declaration.type ??
				(initializer && ts.isSatisfiesExpression(initializer)
					? initializer.type
					: undefined);
			const contract = repositoryType(type);
			const expected =
				declaration.name.text === 'commandsRepository'
					? 'CommandsRepository'
					: declaration.name.text === 'queriesRepository'
						? 'QueriesRepository'
						: undefined;
			if (
				!contract?.endsWith('Repository') ||
				(expected && contract !== expected)
			)
				add(
					declaration,
					'require-typed-repository-contract',
					'Export repositories with their matching port contract.',
				);
		}
	}
}

function checkCompositionCall(node: ts.Node, add: AddFinding): void {
	if (
		ts.isCallExpression(node) &&
		ts.isIdentifier(node.expression) &&
		/(?:Factory|Router)$/.test(node.expression.text) &&
		node.arguments.length !== 1
	)
		add(
			node,
			'require-composition-dependencies',
			`${node.expression.text} must receive its dependencies.`,
		);
}

export function analyzeLayerSource(
	file: string,
	source: string,
): LayerFinding[] {
	const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
	const findings: LayerFinding[] = [];
	const clients = prismaImports(tree);
	const transactions = new Set<string>();
	const queries = /\/infra\/queries-repository\/repository\.ts$/.test(file);
	const repository =
		/\/infra\/(?:commands|queries)-repository\/repository\.ts$/.test(file);
	function add(node: ts.Node, rule: string, details: string): void {
		findings.push({
			file,
			line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
			rule,
			details,
		});
	}
	function visit(node: ts.Node): void {
		checkImport(node, file, add);
		if (file.endsWith('/Composition.ts')) checkCompositionCall(node, add);
		if (queries) checkQueryCall(node, clients, transactions, add);
		ts.forEachChild(node, visit);
	}
	visit(tree);
	if (repository) checkRepositoryExports(tree, add);
	return findings;
}

export function checkLayerConsistency(cloc: ClocResult): LayerFinding[] {
	const findings: LayerFinding[] = [];
	for (const [rawPath, info] of Object.entries(cloc)) {
		if (!('code' in info)) continue;
		const file = rawPath.replace(/\\/g, '/');
		if (
			!/^src\/(?:domains|generic-subdomains)\/[^/]+\/(?:Composition\.ts|ports\/[^/]+\.ts|adapters\/[^/]+\.ts|infra\/(?:commands|queries)-repository\/repository\.ts)$/.test(
				file,
			) ||
			/\.(?:test|spec)\.ts$/.test(file)
		)
			continue;
		findings.push(...analyzeLayerSource(file, fs.readFileSync(file, 'utf8')));
	}
	return findings.sort(
		(a, b) =>
			a.file.localeCompare(b.file) ||
			a.line - b.line ||
			a.rule.localeCompare(b.rule),
	);
}

export function printLayerConsistency(cloc: ClocResult): void {
	const findings = checkLayerConsistency(cloc);
	for (const finding of findings)
		recordArchitectureFindings(finding.rule, [finding]);
	console.log(`Layer consistency: ${findings.length} finding(s).`);
}
