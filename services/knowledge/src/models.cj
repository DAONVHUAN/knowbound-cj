package knowbound_knowledge

import std.collection.*
import std.regex.*
import stdx.encoding.json.*

let KNOWLEDGE_ID_RE: Regex = Regex("^cj(\\.[a-z0-9]+(-[a-z0-9]+)*){2,}$", Array<RegexFlag>())

let TOPICS: HashSet<String> = HashSet<String>([
    "basics_control_flow",
    "functions_lambdas_closures",
    "class_struct_semantics",
    "interface_extension",
    "generics_where",
    "enum_match",
    "option_exceptions",
    "concurrency_spawn_future",
    "packages_build_tools"
])

let REVIEW_STATUSES: HashSet<String> = HashSet<String>([
    "draft", "pending_review", "approved", "rejected"
])

let EDGE_TYPES: HashSet<String> = HashSet<String>([
    "prerequisite", "confusable_with", "used_by", "explains_error"
])

let CONCEPT_TO_CONCEPT: HashSet<String> = HashSet<String>([
    "prerequisite", "confusable_with", "used_by"
])

let SOURCE_REQUIRED_KEYS: Array<String> = [
    "kind", "references", "toolchain_version", "verification_status"
]

public class KnowledgeValidationError <: Exception {
    public var code: String = ""

    public init(code: String, message: String) {
        super("${code}: ${message}")
        this.code = code
    }
}

public struct Concept {
    public let id: String
    public let topic: String
    public let title: String
    public let summary: String
    public let reviewStatus: String

    public init(id: String, topic: String, title: String, summary: String, reviewStatus: String) {
        this.id = id
        this.topic = topic
        this.title = title
        this.summary = summary
        this.reviewStatus = reviewStatus
    }
}

public struct ConceptEdge {
    public let sourceId: String
    public let targetId: String
    public let edgeType: String

    public init(sourceId: String, targetId: String, edgeType: String) {
        this.sourceId = sourceId
        this.targetId = targetId
        this.edgeType = edgeType
    }
}

public struct Misconception {
    public let id: String
    public let topic: String
    public let rootConceptId: String
    public let relatedConceptIds: ArrayList<String>
    public let reviewStatus: String

    public init(
        id: String,
        topic: String,
        rootConceptId: String,
        relatedConceptIds: ArrayList<String>,
        reviewStatus: String
    ) {
        this.id = id
        this.topic = topic
        this.rootConceptId = rootConceptId
        this.relatedConceptIds = relatedConceptIds
        this.reviewStatus = reviewStatus
    }
}

func fail(code: String, message: String): Nothing {
    throw KnowledgeValidationError(code, message)
}

func requireKnowledgeId(id: String, label: String): String {
    if (!KNOWLEDGE_ID_RE.matches(id)) {
        fail("VALIDATION_ERROR", "${label}: invalid knowledge id ${id}")
    }
    return id
}

func requireTopic(topic: String, label: String): String {
    if (!TOPICS.contains(topic)) {
        fail("VALIDATION_ERROR", "${label}: unknown topic ${topic}")
    }
    return topic
}

func requireReviewStatus(status: String, recordId: String): String {
    if (!REVIEW_STATUSES.contains(status)) {
        fail("UNKNOWN_REVIEW_STATUS", "${recordId} has unknown review status ${status}")
    }
    return status
}

func requireEdgeType(edgeType: String, label: String): String {
    if (!EDGE_TYPES.contains(edgeType)) {
        fail("UNKNOWN_EDGE_TYPE", "${label} has unknown edge type ${edgeType}")
    }
    return edgeType
}

func requireNonEmpty(value: String, label: String): String {
    if (value.size == 0) {
        fail("VALIDATION_ERROR", "${label} must be non-empty")
    }
    return value
}

func requireObject(v: JsonValue, label: String): JsonObject {
    match (v.kind()) {
        case JsonKind.JsObject => v.asObject()
        case _ => fail("VALIDATION_ERROR", "${label} must be a JSON object")
    }
}

func requireArray(v: JsonValue, label: String): JsonArray {
    match (v.kind()) {
        case JsonKind.JsArray => v.asArray()
        case _ => fail("VALIDATION_ERROR", "${label} must be a JSON array")
    }
}

func fieldValue(obj: JsonObject, key: String, label: String): JsonValue {
    match (obj.get(key)) {
        case Some(v) => v
        case None => fail("MISSING_SOURCE", "${label} lacks ${key}")
    }
}

func requireStringField(obj: JsonObject, key: String, label: String): String {
    let v = fieldValue(obj, key, label)
    match (v.kind()) {
        case JsonKind.JsString => requireNonEmpty(v.asString().getValue(), "${label}.${key}")
        case _ => fail("VALIDATION_ERROR", "${label}.${key} must be a string")
    }
}

func sourceFieldPresent(v: JsonValue): Bool {
    match (v.kind()) {
        case JsonKind.JsNull => false
        case JsonKind.JsArray => v.asArray().size() > 0
        case JsonKind.JsString => v.asString().getValue().size > 0
        case _ => true
    }
}

func requireSource(obj: JsonObject, recordId: String): Unit {
    let sourceVal = match (obj.get("source")) {
        case Some(v) => v
        case None => fail("MISSING_SOURCE", "${recordId} has no source metadata")
    }
    let source = requireObject(sourceVal, "${recordId}.source")
    for (key in SOURCE_REQUIRED_KEYS) {
        match (source.get(key)) {
            case None => fail("MISSING_SOURCE", "${recordId} source lacks ${key}")
            case Some(v) => if (!sourceFieldPresent(v)) {
                fail("MISSING_SOURCE", "${recordId} source lacks ${key}")
            }
        }
    }
}

func requireVerification(raw: JsonValue, id: String): Unit {
    let ver = requireObject(raw, "${id}.verification")
    requireStringField(ver, "method", id)
    requireStringField(ver, "toolchain_version", id)
    requireStringField(ver, "note", id)
}

func parseRelatedConceptIds(raw: JsonValue, id: String): ArrayList<String> {
    let arr = requireArray(raw, "${id}.related_concept_ids")
    let out = ArrayList<String>()
    for (item in arr.getItems()) {
        match (item.kind()) {
            case JsonKind.JsString =>
                out.add(requireKnowledgeId(item.asString().getValue(), "${id}.related_concept_ids"))
            case _ => fail("VALIDATION_ERROR", "${id}.related_concept_ids items must be strings")
        }
    }
    return out
}

func parseConcept(raw: JsonValue): Concept {
    let obj = requireObject(raw, "concept")
    let id = requireKnowledgeId(requireStringField(obj, "id", "concept"), "concept")
    requireSource(obj, id)
    let review = requireReviewStatus(requireStringField(obj, "review_status", id), id)
    return Concept(
        id,
        requireTopic(requireStringField(obj, "topic", id), id),
        requireStringField(obj, "title", id),
        requireStringField(obj, "summary", id),
        review
    )
}

func parseEdge(raw: JsonValue): ConceptEdge {
    let obj = requireObject(raw, "edge")
    let sourceId = requireKnowledgeId(requireStringField(obj, "source_id", "edge"), "edge.source_id")
    let targetId = requireKnowledgeId(requireStringField(obj, "target_id", "edge"), "edge.target_id")
    let label = "edge ${sourceId}->${targetId}"
    let edgeType = requireEdgeType(requireStringField(obj, "edge_type", label), label)
    return ConceptEdge(sourceId, targetId, edgeType)
}

func parseMisconception(raw: JsonValue): Misconception {
    let obj = requireObject(raw, "misconception")
    let id = requireKnowledgeId(requireStringField(obj, "id", "misconception"), "misconception")
    requireSource(obj, id)
    let review = requireReviewStatus(requireStringField(obj, "review_status", id), id)
    let triggers = requireArray(fieldValue(obj, "trigger_evidence", id), "${id}.trigger_evidence")
    if (triggers.size() < 1) {
        fail("VALIDATION_ERROR", "${id}: trigger_evidence must be non-empty")
    }
    let hints = requireArray(fieldValue(obj, "hint_ladder", id), "${id}.hint_ladder")
    if (hints.size() != 4) {
        fail("VALIDATION_ERROR", "${id}: hint ladder must contain levels 1, 2, 3, 4 in order")
    }
    var expected: Int64 = 1
    for (step in hints.getItems()) {
        let stepObj = requireObject(step, "${id}.hint_ladder[]")
        let levelVal = fieldValue(stepObj, "level", id)
        let level = match (levelVal.kind()) {
            case JsonKind.JsInt => levelVal.asInt().getValue()
            case _ => fail("VALIDATION_ERROR", "${id}: hint level must be int")
        }
        if (level != expected) {
            fail("VALIDATION_ERROR", "${id}: hint ladder must contain levels 1, 2, 3, 4 in order")
        }
        requireStringField(stepObj, "outline", id)
        expected = expected + 1
    }
    match (obj.get("verification")) {
        case None => fail("VALIDATION_ERROR", "${id}: missing verification")
        case Some(v) => requireVerification(v, id)
    }
    let related = match (obj.get("related_concept_ids")) {
        case None => ArrayList<String>()
        case Some(v) => parseRelatedConceptIds(v, id)
    }
    return Misconception(
        id,
        requireTopic(requireStringField(obj, "topic", id), id),
        requireKnowledgeId(requireStringField(obj, "root_concept_id", id), "${id}.root_concept_id"),
        related,
        review
    )
}
