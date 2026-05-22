export const SKILL_API_SPEC = {
  openapi: "3.0.0",
  info: {
    title: "SE AI Fieldcraft – Skill Submission API",
    version: "1.0.0",
    description:
      "Programmatically submit and manage SKILL.md files via the Dynatrace Document API. " +
      "All endpoints require a Dynatrace platform token with document:documents:read/write/delete scopes.",
  },
  servers: [
    {
      url: "https://{tenant}.apps.dynatrace.com",
      variables: { tenant: { default: "qof78400", description: "Your DT environment ID" } },
    },
  ],
  security: [{ ApiToken: [] }],
  components: {
    securitySchemes: {
      ApiToken: {
        type: "apiKey",
        in: "header",
        name: "Authorization",
        description: "Value format: 'Api-Token <your-platform-token>'",
      },
    },
    schemas: {
      Skill: {
        type: "object",
        required: ["id", "name", "description", "source", "tags", "tools", "summary", "bodyLineCount", "content", "uploadedAt"],
        properties: {
          id: { type: "string", description: "Unique ID (can be any string on create; set to doc ID after)" },
          name: { type: "string", description: "Skill name, matches the SKILL.md filename prefix" },
          description: { type: "string" },
          source: { type: "string", description: "e.g. 'Claude Code', 'Github CoPilot'" },
          category: { type: "string", description: "e.g. 'Observability', 'AI/ML'" },
          tags: { type: "array", items: { type: "string" } },
          tools: { type: "array", items: { type: "string" } },
          model: { type: "string" },
          summary: { type: "string" },
          bodyLineCount: { type: "integer" },
          content: { type: "string", description: "Full SKILL.md content" },
          uploadedAt: { type: "string", format: "date-time" },
        },
      },
    },
  },
  paths: {
    "/platform/document/v1/documents": {
      post: {
        summary: "Submit a skill",
        description:
          "Creates a new skill document. The content part must be a JSON-encoded Skill object " +
          "serialized as application/json.",
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["metadata", "content"],
                properties: {
                  metadata: {
                    type: "string",
                    description:
                      'JSON: {"name":"<skill-name>","type":"se-ai-fieldcraft-skill","description":"<brief>"}',
                  },
                  content: {
                    type: "string",
                    format: "binary",
                    description: "JSON-encoded Skill object (application/json)",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Skill created" },
          "400": { description: "Invalid request body" },
          "401": { description: "Missing or invalid API token" },
        },
      },
      get: {
        summary: "List skills",
        description:
          "Returns paginated skill document metadata. Use filter=type == 'se-ai-fieldcraft-skill' to scope results. " +
          "Documents are returned without content — call GET /{id}/content to retrieve the full Skill JSON.",
        parameters: [
          {
            name: "filter",
            in: "query",
            description: "DT filter expression",
            schema: { type: "string", example: "type == 'se-ai-fieldcraft-skill'" },
          },
          { name: "pageSize", in: "query", schema: { type: "integer", default: 100 } },
          { name: "pageKey", in: "query", schema: { type: "string" } },
        ],
        responses: { "200": { description: "Paginated list of skill document metadata" } },
      },
    },
    "/platform/document/v1/documents/{id}/content": {
      get: {
        summary: "Fetch skill content",
        description:
          "Returns the full JSON-encoded Skill object for a document. Use the id from the List skills response. " +
          "The response body is the raw Skill JSON matching the schema below.",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "JSON-encoded Skill object" } },
      },
      put: {
        summary: "Update a skill",
        description:
          "Replaces the content of an existing skill document. You must supply the current optimisticLockingVersion " +
          "to prevent concurrent-write conflicts. Fetch the version from the List skills metadata response.",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          {
            name: "optimisticLockingVersion",
            in: "query",
            required: true,
            schema: { type: "string" },
            description: "Current document version (from GET /documents metadata)",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  content: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Skill updated" } },
      },
    },
    "/platform/document/v1/documents/{id}": {
      delete: {
        summary: "Delete a skill",
        description:
          "Permanently deletes a skill document. Supply the optimisticLockingVersion to prevent accidental deletion " +
          "of a document that was updated concurrently. This action is irreversible.",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          {
            name: "optimisticLockingVersion",
            in: "query",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: { "200": { description: "Skill deleted" } },
      },
    },
  },
};

export function downloadOpenApiSpec(tenant = "qof78400"): void {
  const spec = {
    ...SKILL_API_SPEC,
    servers: [{ url: `https://${tenant}.apps.dynatrace.com` }],
  };
  const json = JSON.stringify(spec, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "se-ai-fieldcraft-openapi.json";
  a.click();
  URL.revokeObjectURL(url);
}
