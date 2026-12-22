const id = { type: "string", pattern: "^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$" };
const role = { type: "string", enum: ["owner", "reviewer"] };
const suggestion = { type: "string", enum: ["bid", "skip", "ask_city"] };
const at = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2})?$" };
const quote = { type: "string", minLength: 1, maxLength: 2000 };

const object = (properties: Record<string, object>, required = Object.keys(properties)) =>
  ({ type: "object", additionalProperties: false, required, properties });
const orNull = (schema: object) => ({ anyOf: [{ type: "null" }, schema] });

const findings = object({
  dueAt: orNull(object({ at, quote })),
  meeting: orNull(object({
    mandatory: { type: "string", enum: ["yes", "no", "unclear"] }, at: orNull(at), quote,
  })),
  questionsDueAt: orNull(object({ at, quote })),
  bondOrInsurance: orNull(object({ quote })),
  licenseOrExperience: orNull(object({ quote })),
});

export const byId = { params: object({ id }) };

export const byNotice = { params: object({ id: { type: "string", pattern: "^[A-Za-z0-9-]{1,40}$" } }) };

export const inbox = {
  querystring: object({
    status: { type: "string", enum: ["pending", "approved", "corrected", "none"] },
    page: { type: "string", pattern: "^[1-9][0-9]{0,4}$" },
  }, []),
};

export const decision = {
  params: byId.params,
  body: object({
    action: { type: "string", enum: ["approve", "correct"] },
    version: { type: "integer", minimum: 1 },
    findings,
    suggestion,
  }, ["action", "version"]),
};

const companyName = { type: "string", minLength: 1, maxLength: 200 };

export const newCompany = { body: object({ name: companyName }) };

export const profile = {
  body: object({
    name: companyName,
    trades: { type: "array", maxItems: 30, items: { type: "string", minLength: 1, maxLength: 100 } },
    canPostBond: { type: "boolean" },
    licenses: { type: "string", maxLength: 2000 },
  }, ["trades", "canPostBond", "licenses"]),
};

export const invite = { body: object({ role }) };
