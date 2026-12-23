import ts from 'typescript';

export function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
	return (
		ts.canHaveModifiers(node) &&
		(ts.getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false)
	);
}

export function isInfrastructureImport(specifier: string): boolean {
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

export function callName(expression: ts.Expression): string | undefined {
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
