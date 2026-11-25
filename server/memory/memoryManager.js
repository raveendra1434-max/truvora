import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MEMORY_FILE = path.resolve(__dirname, "../memory/memory.json");

const memoryStore = new Map();

/* Load memory from disk */
function loadAllMemory() {
  if (!fs.existsSync(MEMORY_FILE)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(MEMORY_FILE, "utf8"));
  } catch (error) {
    console.error("Memory file read error:", error);
    return {};
  }
}

/* Save Memory */
function saveMemory(userId, key, value) {
  const data = loadAllMemory();

  // Load existing memory for this user
  const userMemory = data[userId] || {};

  // Support both saveMemory(userId, key, value)
  // and saveMemory(userId, { key: value })
  if (typeof key === "object" && key !== null && value === undefined) {
    Object.assign(userMemory, key);
  } else {
    userMemory[key] = value;
  }

  // Preserve all other users' memories
  data[userId] = userMemory;

  memoryStore.set(userId, userMemory);

  fs.writeFileSync(
    MEMORY_FILE,
    JSON.stringify(data, null, 2),
    "utf8"
  );
}

/* Get Memory */
function getMemory(userId) {
  const data = loadAllMemory();

  if (data[userId]) {
    memoryStore.set(userId, data[userId]);
    return data[userId];
  }

  memoryStore.delete(userId);
  return {};
}

/* Clear Memory */
function clearMemory(userId) {
  memoryStore.delete(userId);

  const data = loadAllMemory();

  delete data[userId];

  fs.writeFileSync(
    MEMORY_FILE,
    JSON.stringify(data, null, 2),
    "utf8"
  );

  console.log("MEMORY CLEARED:", userId);
}

/* Add Conversation */
function addConversation(userId, userMessage, aiReply) {
  const memory = getMemory(userId);

  if (!memory.conversations) {
    memory.conversations = [];
  }

  // Current server format
  if (
    aiReply === undefined &&
    userMessage &&
    typeof userMessage === "object"
  ) {
    memory.conversations.push({
      role: userMessage.role,
      content: userMessage.content,
      time: new Date().toISOString(),
    });
  } else {
    // Older format
    memory.conversations.push({
      user: userMessage,
      assistant: aiReply,
      time: new Date().toISOString(),
    });
  }

  saveMemory(userId, "conversations", memory.conversations);

  console.log("MEMORY SAVED:", memory.conversations.length);
}

/* Save Project */
function saveProject(userId, projectName, projectData) {
  const memory = getMemory(userId);

  if (!memory.projects) {
    memory.projects = {};
  }

  memory.projects[projectName] = projectData;

  saveMemory(userId, "projects", memory.projects);

  console.log("PROJECT SAVED:", projectName);
}

export {
  saveMemory,
  getMemory,
  clearMemory,
  addConversation,
  saveProject,
};