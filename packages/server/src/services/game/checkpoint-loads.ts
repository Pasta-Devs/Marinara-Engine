// How often this server loaded a checkpoint of a chat: work that waited on a model asks here, with the chat's metadata
// queue held, whether the game it began in is still the one it would write to.
const loads = new Map<string, number>();

export const checkpointLoads = (chatId: string): number => loads.get(chatId) ?? 0;

export const countCheckpointLoad = (chatId: string): void => void loads.set(chatId, checkpointLoads(chatId) + 1);
