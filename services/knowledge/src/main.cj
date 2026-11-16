package knowbound_knowledge

import std.env.*
import std.fs.*

main(): Int64 {
    let args = getCommandLine()
    var seedDir = Path("../../data/course_seed")
    var i: Int64 = 1
    while (i < args.size) {
        if (args[i] == "--seed-dir" && i + 1 < args.size) {
            seedDir = Path(args[i + 1])
            i = i + 2
        } else if (args[i] == "check") {
            i = i + 1
        } else {
            seedDir = Path(args[i])
            i = i + 1
        }
    }

    let report = checkSeed(seedDir)
    printReport(report)
    return if (report.ok) {
        0
    } else {
        1
    }
}
