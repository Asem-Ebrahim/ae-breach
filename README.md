# AE Breach

This removes the security checks from your web app one at a time, runs your tests, then tries to break in. You find out which checks could vanish without anyone noticing, and you get the tests you were missing.

![A thief walks through a missing door while the building of the example shop stays silent](docs/breach.png)

**[See what it found in the example shop, and try the heist yourself](https://asem-ebrahim.github.io/ae-breach/)**

## Why

Green tests tell you the app does what it should. They rarely tell you it says no when it should. Someone deletes the line that checks who owns an order, every test still passes, and the next release shows everybody's orders to everybody.

So AE Breach makes that mistake on purpose, in a copy of your project:

1. **Find.** It reads your Express app and looks for everything that turns a request away: sign-in, permissions, ownership, input checks and limits. I call those guards.
2. **Break.** It takes one guard out.
3. **Test.** It runs your tests. If one fails, good, that guard has an alarm. If they all pass, nobody would have noticed.
4. **Break in.** It starts the copy and sends real requests, like Omar trying to open Sara's order.
5. **Fix.** It writes a test for each gap. The test only counts if it passes on your app and fails once the guard is gone.

It also catches routes that never had a guard, by asking for things only someone else should see in their list.

## Use it

You need [Node.js](https://nodejs.org) 24 or newer and an Express project in JavaScript or TypeScript whose tests run with one command.

Add a `breach.json` to your project so it knows how to start the app and who can sign in:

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

The app has to listen on the port in `PORT`. Two people with the same rights, each with some things of their own, are enough to try stealing. Then run:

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

The report is one file, `.breach/report.html`. You can open it and share it, since passwords and tokens in the answers are blacked out. Add `.breach` to your `.gitignore`.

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

- It only reads your project. The breaking happens in copies in the temporary folder, and they get deleted at the end. Only `--write` adds a file, and the report goes into `.breach`.
- It doesn't copy `.env` files or pass on the variables from your terminal. The app only gets a database address if you write it into `breach.json`. **Use a test database**, because the break-ins change and delete things.
- Requests only go to the copy it started on your computer. I left out any option to aim it somewhere else.
- It runs the project's code, same as `npm test`. Don't use it on code you don't trust.

## What it can't do

- It only knows Express. Guards inside SQL or unusual packages show up as "not checked", but it can miss other odd code and not tell you. Compare `--list` with what you know about your app.
- "No alarm" is measured. "Break-in not possible" just means the requests it tried didn't work.
- An alarm means some test failed. It may have failed because the app crashed, not because it checks the guard.
- Things need an `id`, `_id`, `uuid` or `slug`, and a list in which people see their own, before AE Breach can try to steal them.

## Try it on the example

```
git clone https://github.com/Asem-Ebrahim/ae-breach
cd ae-breach
npm install
npm run demo
```

`examples/shop` is a small shop with 15 tests, all passing. Only 11 of its 22 guards have an alarm. Add the 10 new tests and it's 21. The last one crashes the app when you take it out, so there's nothing to steal behind it. One route has no guard at all.

## Development

```
npm test
npm run check
npm run build
```

[DECISIONS.md](DECISIONS.md) has the reasons behind how I built it.

## License

MIT, © 2026 Asem Ebrahim
