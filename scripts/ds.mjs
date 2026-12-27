#!/usr/bin/env node
// `npm run ds <command>`: the system's own commands (#154). Each lives in a
// module of its own, imported once it is asked for, so a broken token source
// stops only the commands that read it. There are no flags: npm keeps an
// unknown `--flag` for itself unless a `--` comes first.
const COMMANDS = {
  "add component": {
    takes: ["<name>"],
    says: "a new component folder, with a draft of its contract",
    run: async name => (await import("./add-component.mjs")).addComponent(name),
  },
  "add token": {
    takes: ["<id>", "<value>", "[<dark value>]"],
    says: "a token: a value like 40px, or the id of the token it points at",
    // npm keeps a word that starts with a minus, so a negative value never
    // arrives: the usage is all this can say.
    note: "a negative value takes a -- first: npm run ds -- add token spacing.n4 -4px",
    run: async (...args) => (await import("./add-token.mjs")).addToken(...args),
  },
  check: {
    takes: [],
    says: "every step of the gate, and which ones failed",
    run: async () => (await import("./check.mjs")).check(),
  },
  doctor: {
    takes: [],
    says: "what is wrong with this checkout, and how to fix it",
    run: async () => (await import("./doctor.mjs")).doctor(),
  },
}

const line = name => ["npm run ds", name, ...COMMANDS[name].takes].join(" ")
const width = Math.max(...Object.keys(COMMANDS).map(name => line(name).length))
const list = Object.entries(COMMANDS)
  .map(([name, { says }]) => `  ${line(name).padEnd(width)}  ${says}`)
  .join("\n")

const words = process.argv.slice(2)
const name = Object.keys(COMMANDS).find(
  command => words.slice(0, command.split(" ").length).join(" ") === command,
)
const args = words.slice(name?.split(" ").length)
const fail = message => {
  console.error(message)
  process.exitCode = 1
}

if (!words.length) console.log(list)
else if (!name) fail(`✗ no command "${words.join(" ")}"\n\n${list}`)
else {
  const { takes, run, note } = COMMANDS[name]
  const needed = takes.filter(arg => !arg.startsWith("[")).length
  if (args.length < needed || args.length > takes.length)
    fail(`usage: ${line(name)}${note ? `\n  ${note}` : ""}`)
  else
    try {
      if (await run(...args)) process.exitCode = 1
    } catch (error) {
      fail(`✗ ${error.message}`)
    }
}
