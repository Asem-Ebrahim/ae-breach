# AE Breach

Takes the guards out of your web app one at a time, runs your tests and then breaks in. You learn which guards could disappear without anyone noticing, and you get the missing tests.

![A thief walks through a missing door while the building of the example shop stays silent](docs/breach.png)

**[See what it found in the example shop, and try the heist yourself](https://asem-ebrahim.github.io/ae-breach/)**

## Why

A green test run says that the app does what it should. It rarely says that the app refuses what it should. Somebody deletes the line that checks the owner of an order, every test still passes, and the next release hands out the orders of all customers.

AE Breach makes exactly this mistake on purpose, in a copy of your project:

1. **Find.** It reads the code of your Express app and finds everything that turns requests away: sign-in, permissions, ownership, input checks and limits.
2. **Break.** It takes one guard out.
3. **Test.** It runs your tests. If one fails, the guard has an alarm. If all pass, nobody would have noticed.
4. **Break in.** It starts the copy and sends real requests, for example as Omar who wants to see the order of Sara.
5. **Fix.** It writes a test for every gap, and proves it: the test has to pass on your app and to fail without the guard.

It also finds routes where a guard was never built, by asking for things that only somebody else can see in their list.

## Use it

You need [Node.js](https://nodejs.org) 24 or newer and an Express project in JavaScript or TypeScript whose tests run with one command.

Put a file `breach.json` into your project. It says how the app starts and who can sign in:

```json
{
  "test": "npm test",
  "start": "node src/server.js",
  "login": "POST /login",
  "people": {
    "sara": { "email": "sara@example.test", "password": "sunflower-42" },
    "omar": { "email": "omar@example.test", "password": "blue-kettle-7" }
  }
}
```

The app has to listen on the port in the variable `PORT`. Two people with the same rights and things of their own are enough to try stealing. Then run:

```
npx github:Asem-Ebrahim/ae-breach --live
```

| Option | What it does |
| --- | --- |
| `--live` | Shows every break-in in the browser while it happens |
| `--write` | Puts the new tests into your project |
| `--min 80` | Fails when fewer than 80% of the guards have an alarm, for CI |
| `--list` | Only shows the guards it finds, and runs nothing |
| `--workers 1` | One copy at a time, for tests that need a fixed port or a shared database |
| `--json` | Prints the report as JSON |

The report is a single file, `.breach/report.html`, which you can open and share. Passwords and tokens in answers are blacked out in it. Add `.breach` to your `.gitignore`.

<details>
<summary>More settings for breach.json</summary>

| Setting | Meaning |
| --- | --- |
| `build` | A command that runs once in every copy, for projects that are compiled |
| `env` | Variables for the app and the tests, such as the address of a test database |
| `bodies` | Example requests for routes that no test calls: `{ "POST /orders": { "quantity": 1 } }` |
| `tests` | Where the new tests go. The default is `tests/breach.test.mjs` |

</details>

## What it touches

- Your project is only read. Everything happens in copies in the temporary folder, which are deleted at the end. Only `--write` adds a file, and the report goes into `.breach`.
- Files named `.env` are not copied, and variables of your terminal are not passed on. A database address reaches the app only when you write it into `breach.json`. **Use a test database**: the break-ins change and delete things.
- Requests go to the copy that AE Breach has started on your computer. There is no option to aim at another address.
- It runs the code of the project, as `npm test` does. Do not use it on code you do not trust.

## What it cannot do

- It understands Express. Guards inside SQL texts or unusual packages are listed as "not checked", but other unusual code can be missed without a word. Compare `--list` with what you know about your app.
- "No alarm" is measured. "Break-in not possible" only means that the requests it tried did not work.
- An alarm means that some test failed. That test may have failed because the app crashed, and not because it checks the guard.
- Things need an `id`, `_id`, `uuid` or `slug`, and a list in which people see their own, before AE Breach can try to steal them.

## Try it on the example

```
git clone https://github.com/Asem-Ebrahim/ae-breach
cd ae-breach
npm install
npm run demo
```

`examples/shop` is a small shop with 15 tests that all pass. 11 of its 22 guards have an alarm. With the 10 new tests it is 21. The last one crashes the app when it is gone, so there is nothing to steal behind it. One route has no guard at all.

## Development

```
npm test
npm run check
npm run build
```

[DECISIONS.md](DECISIONS.md) explains why it is built this way.

## License

MIT, © 2026 Asem Ebrahim
