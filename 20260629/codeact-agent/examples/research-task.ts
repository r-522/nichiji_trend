// Programmatic example: embed the CodeAct agent in your own code.
//
//   node examples/research-task.ts
//
// Shows building a custom toolset + scripted plan and reading the structured run
// trace, rather than going through the CLI.

import { CodeActAgent } from "../src/agent.ts";
import { MockCodeActLLM } from "../src/llm.ts";
import { buildToolset } from "../src/tools.ts";

const plan = [
  "```js\nmemory.topics = listTopics();\nconsole.log('topics:', memory.topics.join(', '));\n```",
  "```js\nmemory.codeAct = webSearch('code-as-action');\nconsole.log(memory.codeAct.map(h => h.name));\n```",
  "```js\nfinal_answer({ topics: memory.topics, codeActProjects: memory.codeAct.map(h => h.name) });\n```",
];

const agent = new CodeActAgent(new MockCodeActLLM(plan), buildToolset(), { maxSteps: 6 });
const run = await agent.run("Summarise the agent-framework landscape in the corpus.");

console.log(`finished=${run.finished} in ${run.steps.length} steps`);
console.log("answer:", JSON.stringify(run.answer, null, 2));
