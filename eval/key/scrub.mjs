const BLOCK_TAG = /<\s*\/?\s*(?:p|br|li|ul|ol|h[1-6]|table|tbody|thead|tr|div)\b[^>]*>/gi;
const CELL_TAG = /<\s*\/?\s*t[dh]\b[^>]*>/gi;
const INLINE_TAG = /<\s*\/?\s*(?:span|strong|b|i|u|em|sup|sub|a|s|font)\b[^>]*>/gi;
const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"' };

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (whole, name) => NAMED_ENTITIES[name.toLowerCase()] ?? whole);
}

function htmlToText(html) {
  const spaced = html.replace(BLOCK_TAG, "\n").replace(CELL_TAG, " ").replace(INLINE_TAG, "");
  return decodeEntities(spaced)
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .split("\n")
    .map((line) => line.replace(/[\s\u0000-\u001f]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function toText(row) {
  return [row.additional_description_1, row.other_info_1].filter(Boolean).map(htmlToText).filter(Boolean).join("\n");
}

const NOT_A_PERSON = /^\W*$|n\/a|cuny|city university|procurement|manager|hotline|nycedc|real estate|contracts|@/i;
const MEETING_HOSTS = "[\\w.-]*(?:zoom|zoomgov|webex|teams\\.microsoft|teams\\.live|formstack|meet\\.google|gotomeeting|safelinks\\.protection\\.outlook|tinyurl|bit|rb|wkf|aka)\\.(?:com|us|ly|gy|ms)";
const MEETING_LINK = new RegExp(`(?:https?:\\/\\/)?\\b${MEETING_HOSTS}(?:\\/\\S*?(?=Mandatory:|Pre[- ]bid|Bid opening|\\s|$))?`, "gi");
const VIDEO_ADDRESS = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g;
const EMAIL = /[\w.+'-]+\s?@\s?[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const PASSWORD = /(pass\s?(?:code|word)\s*:(?: *|\s*(?=[a-z]*\d)))(\S+?)(?=Mandatory|Need|[.,;)]*(?:\s|$))/gi;
const ID_DIGITS = "\\d{3,}(?:[ -](?:\\d{2,}|\\d(?![\\d.:/])))*(?:\\s?#+)?";
const LABELLED_ID = new RegExp(`((?:meeting|conference|conf\\.?|webinar|event|access|video)\\s*(?:id|number|code|#)\\)?[\\s:#(]*)${ID_DIGITS}`, "gi");
const BARE_ID = /\b\d(?:[\d ]{5,})\d ?#+/g;
const DIAL_CODES = "(?:\\s*,+\\s*\\*?\\d[\\d ]*#+|\\s*,,+\\s*\\*?\\d[\\d ]{5,}#*|,+\\*\\d+#*)*";
const PHONE = new RegExp(`(?:\\+\\s*)*(?:\\b1[\\s.-]*)?(?:\\(\\s*\\d{3}\\s*\\)|\\b\\d{3})[\\s.\\-\\u2010-\\u2015]*\\d{3}[\\s.\\-\\u2010-\\u2015]+\\d{4}\\b${DIAL_CODES}(?:\\s*(?:ext|x)\\.?\\s*\\d+)?`, "gi");
const PLAIN_PHONE = new RegExp(`\\+\\s?1?\\d{10}\\b${DIAL_CODES}`, "g");

const NOT_A_NAME_WORD = "(?:Department|Unit|Support|Team|Office|Procurement|Manager|Analyst|Email|Agency|Conservancy|Compliance|Concessions|Advisors|Services|Division|Question|Deadline|York|Island|City|Street|Bronx|Brooklyn|Queens|Manhattan)";
const FULL_NAME = `(?!(?:\\w+ )?${NOT_A_NAME_WORD}\\b)[A-Z][a-z]+ (?:[A-Z]\\.? )?[A-Z][a-z]+`;
// Staff named in the notice but missing from its contact field.
const NAME_BY_EMAIL = new RegExp(`\\b${FULL_NAME}(?=(?:,? (?:at|via e-?mail)|,|:| ?-)? ?[(<]?\\[email\\])`, "g");
const NAME_BY_TITLE = new RegExp(`(?<=contact(?:ing)? )${FULL_NAME}(?=, (?:Senior |Deputy )?(?:Project Manager|Director))`, "g");

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function personNames(contactName) {
  return (contactName ?? "").split("/").map((name) => name.replace(/\s+/g, " ").trim()).filter((name) => name.includes(" ") && !NOT_A_PERSON.test(name));
}

function namePattern(name) {
  const words = name.includes(",") ? name.split(",").reverse().join(" ").trim().split(" ") : name.split(" ");
  const first = escapeRegExp(words[0]);
  const last = escapeRegExp(words.at(-1));
  const full = words.map(escapeRegExp).join("\\s+");
  return new RegExp(`\\b(?:${full}|${first}\\s+(?:[A-Z]\\.?\\s+)?${last}|${last},\\s*${first}|(?:Mr|Ms|Mrs|Dr)\\.?\\s+${last})\\b`, "gi");
}

export function scrub(text, row, otherNames = []) {
  const names = [...new Set([...personNames(row.contact_name), ...otherNames])];
  const withoutNames = names.reduce((current, name) => current.replace(namePattern(name), "[contact]"), text);
  return withoutNames
    .replace(EMAIL, "[email]")
    .replace(MEETING_LINK, "[link]")
    .replace(VIDEO_ADDRESS, "[link]")
    .replace(PASSWORD, "$1[password]")
    .replace(PHONE, "[phone]")
    .replace(PLAIN_PHONE, "[phone]")
    .replace(LABELLED_ID, "$1[meeting id]")
    .replace(BARE_ID, "[meeting id]")
    .replace(NAME_BY_EMAIL, "[contact]")
    .replace(NAME_BY_TITLE, "[contact]");
}
