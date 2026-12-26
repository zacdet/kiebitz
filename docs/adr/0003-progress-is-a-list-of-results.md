# Progress is a list of results, and every number is computed from it

We store each result as its own entry with a unique id and never change it. Rating, range, verdicts and suggestions are always computed from the list. That way progress from the Mac app and the browser can be merged by keeping every id once, reading the same file twice changes nothing, and a better formula applies to old results too.

## Consequences

Counters and ratings are never stored as the truth, only cached. The file format carries a version, because old files must stay readable.
