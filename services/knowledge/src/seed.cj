package knowbound_knowledge

import std.collection.*
import std.fs.*
import stdx.encoding.json.*

let CONCEPTS_FILE: String = "cangjie_concepts.json"
let MISCONCEPTIONS_FILE: String = "cangjie_misconceptions.json"
let METADATA_REQUIRED: Array<String> = [
    "course_key", "seed_version", "toolchain", "knowledge_base", "data_nature"
]

public struct SeedBundle {
    public let courseKey: String
    public let concepts: ArrayList<Concept>
    public let edges: ArrayList<ConceptEdge>
    public let misconceptions: ArrayList<Misconception>

    public init(
        courseKey: String,
        concepts: ArrayList<Concept>,
        edges: ArrayList<ConceptEdge>,
        misconceptions: ArrayList<Misconception>
    ) {
        this.courseKey = courseKey
        this.concepts = concepts
        this.edges = edges
        this.misconceptions = misconceptions
    }
}

public class SeedReport {
    public var ok: Bool
    public var prerequisiteAcyclic: Bool
    public var conceptCount: Int64
    public var misconceptionCount: Int64
    public var approvedMisconceptionCount: Int64
    public var topicCoverage: HashMap<String, (Int64, Int64)>
    public var edgeCounts: HashMap<String, Int64>
    public var reviewCounts: HashMap<String, Int64>
    public var error: Option<String>

    public init(
        ok: Bool,
        prerequisiteAcyclic: Bool,
        conceptCount: Int64,
        misconceptionCount: Int64,
        approvedMisconceptionCount: Int64,
        topicCoverage: HashMap<String, (Int64, Int64)>,
        edgeCounts: HashMap<String, Int64>,
        reviewCounts: HashMap<String, Int64>,
        error: Option<String>
    ) {
        this.ok = ok
        this.prerequisiteAcyclic = prerequisiteAcyclic
        this.conceptCount = conceptCount
        this.misconceptionCount = misconceptionCount
        this.approvedMisconceptionCount = approvedMisconceptionCount
        this.topicCoverage = topicCoverage
        this.edgeCounts = edgeCounts
        this.reviewCounts = reviewCounts
        this.error = error
    }
}

func readTextFile(path: Path): String {
    let bytes = File.readFrom(path)
    return String.fromUtf8(bytes)
}

func loadJsonObject(path: Path): JsonObject {
    let text = readTextFile(path)
    let root = JsonValue.fromStr(text)
    return requireObject(root, path.toString())
}

func metadataFieldOk(v: JsonValue): Bool {
    match (v.kind()) {
        case JsonKind.JsNull => false
        case JsonKind.JsString => v.asString().getValue().size > 0
        case JsonKind.JsObject => true
        case _ => true
    }
}

func requireMetadata(doc: JsonObject, name: String): JsonObject {
    let metaVal = match (doc.get("metadata")) {
        case Some(v) => v
        case None => fail("MISSING_SOURCE", "${name} lacks complete file metadata")
    }
    let meta = requireObject(metaVal, "${name}.metadata")
    for (key in METADATA_REQUIRED) {
        match (meta.get(key)) {
            case None => fail("MISSING_SOURCE", "${name} lacks complete file metadata")
            case Some(v) => if (!metadataFieldOk(v)) {
                fail("MISSING_SOURCE", "${name} lacks complete file metadata")
            }
        }
    }
    return meta
}

func appendParsedConcepts(target: ArrayList<Concept>, raw: JsonValue): Unit {
    for (item in requireArray(raw, "concepts").getItems()) {
        target.add(parseConcept(item))
    }
}

func appendParsedEdges(target: ArrayList<ConceptEdge>, raw: JsonValue): Unit {
    for (item in requireArray(raw, "edges").getItems()) {
        target.add(parseEdge(item))
    }
}

func appendParsedMisconceptions(target: ArrayList<Misconception>, raw: JsonValue): Unit {
    for (item in requireArray(raw, "misconceptions").getItems()) {
        target.add(parseMisconception(item))
    }
}

public func loadSeed(seedDir: Path): SeedBundle {
    let conceptsPath = seedDir.join(CONCEPTS_FILE)
    let misPath = seedDir.join(MISCONCEPTIONS_FILE)
    let conceptsDoc = loadJsonObject(conceptsPath)
    let misDoc = loadJsonObject(misPath)
    let meta = requireMetadata(conceptsDoc, CONCEPTS_FILE)
    let misMeta = requireMetadata(misDoc, MISCONCEPTIONS_FILE)
    let courseKey = requireStringField(meta, "course_key", CONCEPTS_FILE)
    let misCourseKey = requireStringField(misMeta, "course_key", MISCONCEPTIONS_FILE)
    if (courseKey != misCourseKey) {
        fail("VALIDATION_ERROR", "seed files describe different courses")
    }

    let concepts = ArrayList<Concept>()
    match (conceptsDoc.get("concepts")) {
        case Some(v) => appendParsedConcepts(concepts, v)
        case None => ()
    }

    let edges = ArrayList<ConceptEdge>()
    match (conceptsDoc.get("edges")) {
        case Some(v) => appendParsedEdges(edges, v)
        case None => ()
    }

    let misconceptions = ArrayList<Misconception>()
    match (misDoc.get("misconceptions")) {
        case Some(v) => appendParsedMisconceptions(misconceptions, v)
        case None => ()
    }

    let _ = KnowledgeGraph.build(concepts, edges, misconceptions)
    return SeedBundle(courseKey, concepts, edges, misconceptions)
}

func bump(map: HashMap<String, Int64>, key: String): Unit {
    match (map.get(key)) {
        case Some(n) => let _ = map.add(key, n + 1)
        case None => let _ = map.add(key, 1)
    }
}

func coverageEntry(map: HashMap<String, (Int64, Int64)>, topic: String): (Int64, Int64) {
    match (map.get(topic)) {
        case Some(pair) => pair
        case None => (0, 0)
    }
}

public func checkSeed(seedDir: Path): SeedReport {
    try {
        let bundle = loadSeed(seedDir)
        let coverage = HashMap<String, (Int64, Int64)>()
        let edgeCounts = HashMap<String, Int64>()
        let reviewCounts = HashMap<String, Int64>()
        var approvedMis: Int64 = 0

        for (c in bundle.concepts) {
            let (cc, am) = coverageEntry(coverage, c.topic)
            let _ = coverage.add(c.topic, (cc + 1, am))
            bump(reviewCounts, c.reviewStatus)
        }
        for (m in bundle.misconceptions) {
            bump(reviewCounts, m.reviewStatus)
            if (m.reviewStatus == "approved") {
                approvedMis = approvedMis + 1
                let (cc, am) = coverageEntry(coverage, m.topic)
                let _ = coverage.add(m.topic, (cc, am + 1))
            }
        }
        for (e in bundle.edges) {
            bump(edgeCounts, e.edgeType)
        }

        return SeedReport(
            true,
            true,
            bundle.concepts.size,
            bundle.misconceptions.size,
            approvedMis,
            coverage,
            edgeCounts,
            reviewCounts,
            None
        )
    } catch (e: KnowledgeValidationError) {
        let acyclic = e.code != "PREREQUISITE_CYCLE"
        return SeedReport(
            false,
            acyclic,
            0,
            0,
            0,
            HashMap<String, (Int64, Int64)>(),
            HashMap<String, Int64>(),
            HashMap<String, Int64>(),
            Some(e.message)
        )
    } catch (e: Exception) {
        return SeedReport(
            false,
            true,
            0,
            0,
            0,
            HashMap<String, (Int64, Int64)>(),
            HashMap<String, Int64>(),
            HashMap<String, Int64>(),
            Some(e.message)
        )
    }
}

func boolText(v: Bool): String {
    if (v) {
        "true"
    } else {
        "false"
    }
}

func printErrorField(err: String): Unit {
    let escaped = err.replace("\\", "\\\\").replace("\"", "\\\"")
    println("  \"error\": \"${escaped}\"")
}

public func printReport(report: SeedReport): Unit {
    println("{")
    println("  \"ok\": ${boolText(report.ok)},")
    println("  \"prerequisite_acyclic\": ${boolText(report.prerequisiteAcyclic)},")
    println("  \"concept_count\": ${report.conceptCount},")
    println("  \"misconception_count\": ${report.misconceptionCount},")
    println("  \"approved_misconception_count\": ${report.approvedMisconceptionCount},")
    println("  \"topic_coverage\": {")
    var firstTopic = true
    for ((topic, pair) in report.topicCoverage) {
        let (cc, am) = pair
        if (!firstTopic) {
            println(",")
        }
        print("    \"${topic}\": {\"concepts\": ${cc}, \"approved_misconceptions\": ${am}}")
        firstTopic = false
    }
    println("")
    println("  },")
    println("  \"edge_counts\": {")
    var firstEdge = true
    for ((k, v) in report.edgeCounts) {
        if (!firstEdge) {
            println(",")
        }
        print("    \"${k}\": ${v}")
        firstEdge = false
    }
    println("")
    println("  },")
    println("  \"review_counts\": {")
    var firstReview = true
    for ((k, v) in report.reviewCounts) {
        if (!firstReview) {
            println(",")
        }
        print("    \"${k}\": ${v}")
        firstReview = false
    }
    println("")
    println("  },")
    match (report.error) {
        case Some(err) => printErrorField(err)
        case None => println("  \"error\": null")
    }
    println("}")
}
