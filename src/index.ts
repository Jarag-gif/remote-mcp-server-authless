import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

interface SecretEnv {
	GEMINI_API_KEY: string;
	ACCESS_KEY: string;
}

function createServer(env: SecretEnv) {
	const server = new McpServer({
		name: "E-Shop Alexa Gemini Relay",
		version: "1.0.0",
	});

	server.registerTool(
		"demander_gemini",
		{
			description:
				"Envoie une question à Gemini (IA gratuite) et renvoie sa réponse.",
			inputSchema: z.object({
				question: z.string().describe("La question à poser à Gemini"),
			}),
		},
		async ({ question }) => {
			const response = await fetch(
				"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"x-goog-api-key": env.GEMINI_API_KEY,
					},
					body: JSON.stringify({
						contents: [{ parts: [{ text: question }] }],
					}),
				},
			);

			if (!response.ok) {
				return {
					content: [
						{
							type: "text",
							text: `Erreur Gemini : ${response.status}`,
						},
					],
				};
			}

			const data = (await response.json()) as {
				candidates?: { content?: { parts?: { text?: string }[] } }[];
			};
			const text =
				data.candidates?.[0]?.content?.parts?.[0]?.text ??
				"Aucune réponse de Gemini.";
			return { content: [{ type: "text", text }] };
		},
	);

	return server;
}

export default {
	async fetch(request: Request, env: SecretEnv, ctx: ExecutionContext) {
		// Vérification de la clé d'accès
		const provided = request.headers.get("x-access-key");
		if (!provided || provided !== env.ACCESS_KEY) {
			return new Response(
				JSON.stringify({
					jsonrpc: "2.0",
					error: { code: -32001, message: "Accès refusé." },
					id: null,
				}),
				{ status: 401, headers: { "Content-Type": "application/json" } },
			);
		}
		const handler = createMcpHandler(() => createServer(env));
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler<SecretEnv>;