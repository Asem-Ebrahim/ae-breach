# Decisions

**One copy with switches.** Changing a file for every guard would mean a new copy and a new build each time. Instead, every guard in the copy gets a switch, and the variable `AE_BREACH` names the one that is off. All guards share the same copy, and the app without a guard differs from the original in that one place only.

**The attack compares two apps.** A request counts as a break-in only when the app with the guard refuses it and the app without the guard answers it. That way no list of "dangerous" answers is needed, and a public page is never reported.

**Normal requests are learned from the tests.** To attack `POST /orders` you need an order that would be accepted. While the tests run for the first time, a small recorder notes what they send. It is loaded into the test run of the copy and is not part of the app.

**Crashes are not a success.** When a guard is gone and the app fails with an error, nothing was given away. It is still shown as a gap, because the next change to the code can turn the crash into an answer.

**A test has to earn its place.** Every new test runs twice: with the guard, where it has to pass, and without it, where it has to fail. Tests that do not do both are left out.

**Tests for open routes are marked as "todo".** They describe a hole that exists today. As normal tests they would turn the pipeline red the moment somebody uses `--write`.

**The code is read with the TypeScript compiler.** Text patterns alone could not follow a guard through imports, routers and helper functions. The compiler does this for JavaScript too, and it runs nothing.

**Unknown is an answer.** What the tool does not understand is listed. A security tool that stays silent about its blind spots is worse than none.

**A building instead of a table.** "Mutation testing of access control" explains itself to few people. A door that disappears while no bell rings explains itself to everybody. The list next to it holds the same facts for those who need them, and works without 3D.
