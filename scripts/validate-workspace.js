const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const defaultSchemaPath = path.join(root, "docs", "development", "workspace-schema.v0.2.json");
const defaultWorkspacePath = path.join(root, "docs", "development", "sample-workspace.v0.2.json");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function resolveRef(schema, ref) {
  if (!ref.startsWith("#/")) {
    throw new Error(`Unsupported $ref: ${ref}`);
  }
  return ref
    .slice(2)
    .split("/")
    .reduce((current, segment) => current?.[segment], schema);
}

function typeMatches(value, expectedType) {
  if (expectedType === "array") return Array.isArray(value);
  if (expectedType === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (expectedType === "integer") return Number.isInteger(value);
  return typeof value === expectedType;
}

function validateNode(rootSchema, nodeSchema, value, pointer, errors) {
  const schema = nodeSchema.$ref ? resolveRef(rootSchema, nodeSchema.$ref) : nodeSchema;
  if (!schema) {
    errors.push(`${pointer}: schema not found`);
    return;
  }

  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${pointer}: expected const ${JSON.stringify(schema.const)}, received ${JSON.stringify(value)}`);
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${pointer}: expected one of ${schema.enum.join(", ")}, received ${JSON.stringify(value)}`);
  }

  if (schema.type && !typeMatches(value, schema.type)) {
    errors.push(`${pointer}: expected ${schema.type}, received ${Array.isArray(value) ? "array" : typeof value}`);
    return;
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${pointer}: expected >= ${schema.minimum}, received ${value}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${pointer}: expected <= ${schema.maximum}, received ${value}`);
    }
  }

  if (schema.type === "object" && value && typeof value === "object" && !Array.isArray(value)) {
    const properties = schema.properties || {};
    (schema.required || []).forEach((key) => {
      if (!(key in value)) {
        errors.push(`${pointer}: missing required property ${key}`);
      }
    });

    Object.entries(properties).forEach(([key, childSchema]) => {
      if (key in value) {
        validateNode(rootSchema, childSchema, value[key], `${pointer}/${key}`, errors);
      }
    });

    if (schema.additionalProperties === false) {
      Object.keys(value).forEach((key) => {
        if (!(key in properties)) {
          errors.push(`${pointer}: unexpected property ${key}`);
        }
      });
    } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
      Object.entries(value).forEach(([key, childValue]) => {
        if (!(key in properties)) {
          validateNode(rootSchema, schema.additionalProperties, childValue, `${pointer}/${key}`, errors);
        }
      });
    }
  }

  if (schema.type === "array" && Array.isArray(value) && schema.items) {
    value.forEach((item, index) => {
      validateNode(rootSchema, schema.items, item, `${pointer}/${index}`, errors);
    });
  }
}

function validateWorkspace(workspacePath = defaultWorkspacePath, schemaPath = defaultSchemaPath) {
  const schema = readJson(schemaPath);
  const workspace = readJson(workspacePath);
  const errors = [];
  validateNode(schema, schema, workspace, "$", errors);
  return errors;
}

const workspacePath = process.argv[2] ? path.resolve(process.argv[2]) : defaultWorkspacePath;
const schemaPath = process.argv[3] ? path.resolve(process.argv[3]) : defaultSchemaPath;
const errors = validateWorkspace(workspacePath, schemaPath);

if (errors.length) {
  console.error(`Workspace validation failed for ${path.relative(root, workspacePath)}:`);
  errors.forEach((error) => console.error(`- ${error}`));
  process.exit(1);
}

console.log(`Workspace validation passed: ${path.relative(root, workspacePath)}`);
