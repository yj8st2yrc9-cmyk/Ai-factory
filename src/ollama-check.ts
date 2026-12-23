import { universalRegistry } from "./registry.js";
import { OLLAMA_MODEL } from "./connectors/ollama.js";

// Explicit opt-in diagnostic. Never use a user task, another model or a tool.
const result = await universalRegistry.execute("ollama", "generate", {
  taskId: "local-ollama-check",
  prompt: "Reply with the single word OK."
});

if (result.status === "success") {
  console.log(OLLAMA_MODEL + " ha restituito una risposta completa in locale.");
} else {
  console.error("Ollama (" + result.status + ") " + result.reason);
  if (result.status === "unavailable") {
    console.error("Controlla il servizio su 127.0.0.1:11434 e la versione del modello con ollama list.");
  } else {
    console.error("Verifica abilitazione, lista dei costi e permesso generate in docs/OLLAMA_LOCAL.md.");
  }
  process.exitCode = 1;
}
