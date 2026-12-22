export type GhostTapCommand = (params: Record<string, any>) => unknown;

export function startGhostTap(commands?: Record<string, GhostTapCommand>): void;
