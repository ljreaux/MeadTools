import { createContext, useContext } from "react";

// Opens the floating chat. A draft fills the composer when the conversation
// can still accept a message; it is never sent automatically.
export type OpenChat = (draft?: string) => void;

export const ChatLauncherContext = createContext<OpenChat>(() => {});

export const useChatLauncher = () => useContext(ChatLauncherContext);
