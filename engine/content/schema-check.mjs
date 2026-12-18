// A small JSON Schema reader for drop-in content (content/additions/*/<kind>.schema.json). It covers the keywords the
// drop-in schemas use (type, enum, const, pattern, minLength, maxLength, minimum, maximum, required, properties,
// additionalProperties, minProperties, items, minItems, maxItems) and says each problem in plain words: which field, what is wrong,
// and how to fix it. The schema files stay the single source of truth; this reads them. Pure, framework-free.

const typeOf = (value) => (value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value);
const WORDS = { string: "text in quotes", number: "a number", integer: "a whole number", boolean: "true or false", object: "an object { }", array: "a list [ ]", null: "null" };
// As in JSON Schema, a whole number also satisfies "number".
const typeMatches = (value, type) => typeOf(value) === type || (type === "number" && typeOf(value) === "integer");
const shown = (value) => (typeof value === "string" ? `"${value.length > 40 ? `${value.slice(0, 40)}…` : value}"` : JSON.stringify(value)?.slice(0, 40));
const fieldName = (path) => (path ? `"${path}"` : "the file");
const hint = (schema) => (schema.description ? ` (${schema.description})` : "");

/**
 * Every way `value` breaks `schema`, as { field, problem, fix }. Empty: it fits.
 * @param {unknown} value
 * @param {object} schema
 * @param {string} [path] the dotted field path so far
 */
export function schemaProblems(value, schema, path = "") {
  const problems = [];
  const add = (problem, fix) => problems.push({ field: path || "(whole file)", problem: `${fieldName(path)} ${problem}`, fix });
  if (!schema || typeof schema !== "object") return problems;
  const types = [].concat(schema.type ?? []);
  if (types.length && !types.some((type) => typeMatches(value, type))) {
    add(`should be ${types.map((type) => WORDS[type] ?? type).join(" or ")}, but it is ${WORDS[typeOf(value)] ?? typeOf(value)}${value === undefined ? "" : ` (${shown(value)})`}.`, `Write ${WORDS[types[0]] ?? types[0]} here${hint(schema)}.`);
    // A value of the wrong type gets one problem, not a second one from const or enum as well.
    return problems;
  }
  if (schema.const !== undefined && value !== schema.const) add(`must be ${shown(schema.const)}, not ${shown(value)}.`, `Write ${shown(schema.const)}.`);
  if (schema.enum && !schema.enum.includes(value)) add(`${shown(value)} is not one of the allowed values.`, `Use one of: ${schema.enum.join(", ")}.`);
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) add(schema.minLength === 1 ? "is empty." : `is shorter than ${schema.minLength} characters.`, `Fill it in${hint(schema)}.`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) add(`is ${value.length} characters; the limit is ${schema.maxLength}.`, `Cut it to ${schema.maxLength} characters or fewer.`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) add(`${shown(value)} is not in the right form.`, `Write it as the schema asks${hint(schema) || ` (pattern ${schema.pattern})`}.`);
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) add(`is ${value}; the smallest allowed is ${schema.minimum}.`, `Use ${schema.minimum} or more.`);
    if (schema.maximum !== undefined && value > schema.maximum) add(`is ${value}; the largest allowed is ${schema.maximum}.`, `Use ${schema.maximum} or less.`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) add(`has ${value.length} entries; it needs at least ${schema.minItems}.`, `Add ${schema.minItems - value.length} more.`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) add(`has ${value.length} entries; at most ${schema.maxItems} are allowed.`, `Remove ${value.length - schema.maxItems}.`);
    if (schema.items) value.forEach((item, index) => problems.push(...schemaProblems(item, schema.items, `${path}[${index}]`)));
  }
  if (typeOf(value) === "object") {
    if (schema.minProperties !== undefined && Object.keys(value).length < schema.minProperties) add("is empty.", `Add at least ${schema.minProperties} field${schema.minProperties === 1 ? "" : "s"}${hint(schema)}.`);
    for (const key of schema.required ?? []) {
      if (value[key] === undefined) problems.push({ field: path ? `${path}.${key}` : key, problem: `${fieldName(path ? `${path}.${key}` : key)} is missing.`, fix: `Add "${key}"${hint(schema.properties?.[key] ?? {})}.` });
    }
    for (const [key, child] of Object.entries(value)) {
      const childPath = path ? `${path}.${key}` : key;
      const childSchema = schema.properties?.[key];
      if (childSchema) problems.push(...schemaProblems(child, childSchema, childPath));
      // JSON allows no comments, so a drop-in file keeps notes in "$" keys such as "$comment"; they are never unknown.
      else if (schema.additionalProperties === false && !key.startsWith("$")) {
        problems.push({ field: childPath, problem: `${fieldName(childPath)} is not a field this kind of file has.`, fix: `Remove it, or check the spelling against: ${Object.keys(schema.properties ?? {}).join(", ")}.` });
      } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") problems.push(...schemaProblems(child, schema.additionalProperties, childPath));
    }
  }
  return problems;
}
