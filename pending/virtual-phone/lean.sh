# lean.sh: the test build beside two running phones: little memory, and the first to be ended should it run out.
echo 1000 > /proc/self/oom_score_adj; export WORKERS=1 NICE=6 EXTRA="-Dorg.gradle.jvmargs=-Xmx1700m -Pkotlin.compiler.execution.strategy=in-process -Pkotlin.incremental=false"; bash $S/build.sh
