const MEMBER_TYPES = new Set([
	'MethodDefinition',
	'PropertyDefinition',
	'AccessorProperty',
	'TSAbstractMethodDefinition',
	'TSAbstractPropertyDefinition',
	'TSAbstractAccessorProperty',
]);

function isPublic(accessibility) {
	return undefined === accessibility || 'public' === accessibility;
}

function keyName(key, sourceCode) {
	if ('Identifier' === key.type) {
		return key.name;
	}

	if ('Literal' === key.type) {
		return String(key.value);
	}

	return sourceCode.getText(key);
}

function isExecute(member, name) {
	return (
		'execute' === name &&
		'MethodDefinition' === member.type &&
		'method' === member.kind &&
		!member.static
	);
}

function publicParameterProperties(member) {
	if ('MethodDefinition' !== member.type || 'constructor' !== member.kind) {
		return [];
	}

	return member.value.params
		.filter((param) => 'TSParameterProperty' === param.type && isPublic(param.accessibility))
		.map((param) => {
			const target =
				'AssignmentPattern' === param.parameter.type ? param.parameter.left : param.parameter;

			return { node: param, name: target.name };
		});
}

function publicMembers(classBody, sourceCode) {
	return classBody.body.flatMap((member) => {
		if (!MEMBER_TYPES.has(member.type)) {
			return [];
		}

		if ('constructor' === member.kind) {
			return publicParameterProperties(member);
		}

		if ('PrivateIdentifier' === member.key.type || !isPublic(member.accessibility)) {
			return [];
		}

		return [{ node: member, name: keyName(member.key, sourceCode), member }];
	});
}

function checkClass(context, node) {
	const className = node.id?.name ?? 'This use case';
	const members = publicMembers(node.body, context.sourceCode);
	let hasExecute = false;

	for (const { node: memberNode, name, member } of members) {
		if (member && isExecute(member, name)) {
			hasExecute = true;
			continue;
		}

		context.report({
			node: memberNode,
			messageId: 'execute' === name ? 'executeNotMethod' : 'extraPublicMember',
			data: { className, name },
		});
	}

	if (!hasExecute) {
		context.report({ node: node.id ?? node, messageId: 'missingExecute', data: { className } });
	}
}

module.exports = {
	meta: {
		type: 'problem',
		schema: [],
		messages: {
			missingExecute:
				'`{{className}}` is a use case and must declare a public `execute` method.',
			extraPublicMember:
				'`{{className}}` is a use case, so `execute` is its only public member; make `{{name}}` private or move it out.',
			executeNotMethod: '`execute` in `{{className}}` must be a public, non-static method.',
		},
	},
	create(context) {
		return {
			ClassDeclaration(node) {
				checkClass(context, node);
			},
		};
	},
};
