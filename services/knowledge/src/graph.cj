package knowbound_knowledge

import std.collection.*

public class KnowledgeGraph {
    public let concepts: HashMap<String, Concept>
    public let edges: ArrayList<ConceptEdge>
    public let misconceptions: HashMap<String, Misconception>

    public init(
        concepts: HashMap<String, Concept>,
        edges: ArrayList<ConceptEdge>,
        misconceptions: HashMap<String, Misconception>
    ) {
        this.concepts = concepts
        this.edges = edges
        this.misconceptions = misconceptions
    }

    public static func build(
        concepts: ArrayList<Concept>,
        edges: ArrayList<ConceptEdge>,
        misconceptions: ArrayList<Misconception>
    ): KnowledgeGraph {
        let conceptMap = HashMap<String, Concept>()
        let misMap = HashMap<String, Misconception>()

        for (c in concepts) {
            if (conceptMap.contains(c.id)) {
                fail("DUPLICATE_ID", "duplicate concept id ${c.id}")
            }
            let _ = conceptMap.add(c.id, c)
        }
        for (m in misconceptions) {
            if (misMap.contains(m.id) || conceptMap.contains(m.id)) {
                fail("DUPLICATE_ID", "duplicate misconception id ${m.id}")
            }
            let _ = misMap.add(m.id, m)
        }

        for ((_, m) in misMap) {
            if (!conceptMap.contains(m.rootConceptId)) {
                fail("UNKNOWN_NODE", "${m.id} references unknown concept ${m.rootConceptId}")
            }
            for (ref in m.relatedConceptIds) {
                if (!conceptMap.contains(ref)) {
                    fail("UNKNOWN_NODE", "${m.id} references unknown concept ${ref}")
                }
            }
        }

        let seen = HashSet<String>()
        for (e in edges) {
            let label = "${e.edgeType} edge ${e.sourceId}->${e.targetId}"
            let endpoints = [e.sourceId, e.targetId]
            for (node in endpoints) {
                if (!conceptMap.contains(node) && !misMap.contains(node)) {
                    fail("UNKNOWN_NODE", "${label} points to unknown node ${node}")
                }
            }
            let valid = if (CONCEPT_TO_CONCEPT.contains(e.edgeType)) {
                conceptMap.contains(e.sourceId) && conceptMap.contains(e.targetId)
            } else {
                conceptMap.contains(e.sourceId) && misMap.contains(e.targetId)
            }
            if (!valid) {
                fail("INVALID_EDGE_ENDPOINT", "${label} connects wrong node kinds")
            }
            let key = "${e.sourceId}|${e.targetId}|${e.edgeType}"
            if (seen.contains(key)) {
                fail("EDGE_CONFLICT", "duplicate ${label}")
            }
            let _ = seen.add(key)
        }

        ensurePrerequisitesAcyclic(conceptMap, edges)
        return KnowledgeGraph(conceptMap, edges, misMap)
    }
}

func dfsPrerequisite(
    node: String,
    graph: HashMap<String, ArrayList<String>>,
    color: HashMap<String, Int64>,
    path: ArrayList<String>,
    grey: Int64,
    black: Int64,
    white: Int64
): Unit {
    let _ = color.add(node, grey)
    path.add(node)
    let children = match (graph.get(node)) {
        case Some(list) => list
        case None => ArrayList<String>()
    }
    for (child in children) {
        let state = match (color.get(child)) {
            case Some(s) => s
            case None => white
        }
        if (state == grey) {
            var cycle = ""
            var started = false
            for (p in path) {
                if (p == child) {
                    started = true
                }
                if (started) {
                    if (cycle.size > 0) {
                        cycle = "${cycle} -> ${p}"
                    } else {
                        cycle = p
                    }
                }
            }
            fail("PREREQUISITE_CYCLE", "${cycle} -> ${child}")
        } else if (state == white) {
            dfsPrerequisite(child, graph, color, path, grey, black, white)
        }
    }
    let _ = path.remove(at: path.size - 1)
    let _ = color.add(node, black)
}

func ensurePrerequisitesAcyclic(
    concepts: HashMap<String, Concept>,
    edges: ArrayList<ConceptEdge>
): Unit {
    let graph = HashMap<String, ArrayList<String>>()
    for (cid in concepts.keys()) {
        let _ = graph.add(cid, ArrayList<String>())
    }
    for (e in edges) {
        if (e.edgeType == "prerequisite") {
            match (graph.get(e.sourceId)) {
                case Some(list) => list.add(e.targetId)
                case None => fail("UNKNOWN_NODE", "prerequisite source missing: ${e.sourceId}")
            }
        }
    }

    let white: Int64 = 0
    let grey: Int64 = 1
    let black: Int64 = 2
    let color = HashMap<String, Int64>()
    for (cid in concepts.keys()) {
        let _ = color.add(cid, white)
    }

    for (root in concepts.keys()) {
        let state = match (color.get(root)) {
            case Some(s) => s
            case None => white
        }
        if (state == white) {
            dfsPrerequisite(root, graph, color, ArrayList<String>(), grey, black, white)
        }
    }
}
