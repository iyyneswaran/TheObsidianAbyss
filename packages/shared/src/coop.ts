import { defineTypes, MapSchema, Schema } from "@colyseus/schema";
import { wizards, type WizardClassId } from "@obsidian/game-assets";
import { z } from "zod";
import { CombatState } from "./combat.js";

export * from "./combat.js";

export const COOP_ROOM = "coop_dungeon";
export const PARTY_SIZE = 4;
export const TEAM_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const TEAM_CODE_LENGTH = 6;
export const SIMULATION_HZ = 30;
export const PATCH_HZ = 15;
export const INPUT_HZ = 20;
export const INPUT_LEASE_MS = 300;

export const teamCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${TEAM_ALPHABET}]{${TEAM_CODE_LENGTH}}$`));
export const wizardClassSchema = z.enum(
  Object.keys(wizards) as [WizardClassId, ...WizardClassId[]],
);
export const partyRequestSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("kingdom"), wizard: wizardClassSchema }),
  z.strictObject({ action: z.literal("arena") }),
  z.strictObject({
    action: z.literal("create"),
    wizard: wizardClassSchema,
    dungeon: z.enum(["expedition", "classic"]).optional(),
  }),
  z.strictObject({
    action: z.literal("join"),
    code: teamCodeSchema,
    wizard: wizardClassSchema,
  }),
  z.strictObject({ action: z.literal("reconnect"), code: teamCodeSchema }),
]);
export type PartyRequest = z.infer<typeof partyRequestSchema>;

export const chatSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .refine((s) =>
      Array.from(s).every(
        (c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127,
      ),
    ),
});
export interface PartyMessage {
  id: number;
  slot: number;
  name: string;
  text: string;
}

export const startSchema = z.strictObject({ confirmIncomplete: z.boolean() });
export const classSelectionSchema = z.strictObject({
  wizard: wizardClassSchema,
});
const directionSchema = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
export const movementSchema = z.strictObject({
  sequence: z.number().int().min(1).max(0xffffffff),
  horizontal: directionSchema,
  vertical: directionSchema,
});
export type MoveInput = z.infer<typeof movementSchema>;

export const ARENA_ROOM = "battle_arena";
export const KINGDOM_ROOM = "arcane_kingdom";
const itemSchema = z.enum(["fish", "mint", "shard", "tonic", "charm"]);
export const kingdomCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("walk"),
    x: z.number().finite().min(0).max(1586),
    y: z.number().finite().min(0).max(992),
  }),
  z.strictObject({
    action: z.literal("offer"),
    target: z.string().uuid(),
    give: itemSchema,
    want: itemSchema,
  }),
  z.strictObject({
    action: z.enum(["accept", "cancel"]),
    id: z.string().uuid(),
  }),
  z.strictObject({
    action: z.enum([
      "enter",
      "travel",
      "fish",
      "reel",
      "loot",
      "buyMint",
      "buyShard",
      "sellFish",
      "sellTonic",
      "sellCharm",
      "brew",
      "forge",
      "drink",
      "store",
    ]),
  }),
]);
export type KingdomCommand = z.infer<typeof kingdomCommand>;
export const arenaCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    size: z.union([z.literal(2), z.literal(4)]),
    wizard: wizardClassSchema,
  }),
  z.strictObject({
    action: z.literal("join"),
    code: teamCodeSchema,
    wizard: wizardClassSchema,
  }),
  z.strictObject({ action: z.literal("wizard"), wizard: wizardClassSchema }),
  z.strictObject({ action: z.literal("challenge"), code: teamCodeSchema }),
  z.strictObject({
    action: z.enum(["find", "host", "cancel", "leave", "return"]),
  }),
]);
export type ArenaCommand = z.infer<typeof arenaCommand>;
export interface ArenaMember {
  companion?: string;
  id: string;
  name: string;
  wizard: WizardClassId;
}
export interface ArenaLobby {
  me: string;
  code: string;
  size: 2 | 4;
  members: ArenaMember[];
  queue: "open" | "auto" | "private" | "battle";
  challenge: string;
}

export type PartyPhase = "LOBBY" | "STARTING" | "ACTIVE" | "ENDED";
export type PlayerConnection = "CONNECTED" | "DISCONNECTED_PROTECTED" | "LEFT";
export type PlayerLife = "ALIVE" | "DEAD";
export type Facing = "up" | "down" | "left" | "right";

export class CoopPlayer extends Schema {
  declare companion: string;
  declare name: string;
  declare wizard: WizardClassId;
  declare slot: number;
  declare connection: PlayerConnection;
  declare life: PlayerLife;
  declare x: number;
  declare y: number;
  declare facing: Facing;
  declare moving: boolean;
  declare hazardous: boolean;
  declare acknowledged: number;
  declare hp: number;
  declare maxHp: number;
  declare mp: number;
  declare maxMp: number;
  declare statuses: string;
  declare castAck: number;
  declare skill3: string;
  declare ultimate: string;
  declare cooldowns: MapSchema<number>;

  constructor() {
    super();
    this.name = "";
    this.companion = "";
    this.wizard = "fire";
    this.slot = 0;
    this.connection = "CONNECTED";
    this.life = "ALIVE";
    this.x = 0;
    this.y = 0;
    this.facing = "down";
    this.moving = false;
    this.hazardous = false;
    this.acknowledged = 0;
    this.hp = this.maxHp = this.mp = this.maxMp = this.castAck = 0;
    this.statuses = "";
    this.skill3 = this.ultimate = "";
    this.cooldowns = new MapSchema<number>();
  }
}

defineTypes(CoopPlayer, {
  companion: "string",
  name: "string",
  wizard: "string",
  slot: "uint8",
  connection: "string",
  life: "string",
  x: "float32",
  y: "float32",
  facing: "string",
  moving: "boolean",
  hazardous: "boolean",
  acknowledged: "uint32",
  hp: "uint16",
  maxHp: "uint16",
  mp: "uint16",
  maxMp: "uint16",
  statuses: "string",
  skill3: "string",
  ultimate: "string",
  castAck: "uint32",
  cooldowns: { map: "uint16" },
});

export class CoopState extends Schema {
  declare dungeon: string;
  declare exploration: string;
  declare code: string;
  declare leaderId: string;
  declare phase: PartyPhase;
  declare tick: number;
  declare players: MapSchema<CoopPlayer>;
  declare combat: CombatState;

  constructor() {
    super();
    this.dungeon = "classic";
    this.exploration = "";
    this.code = "";
    this.leaderId = "";
    this.phase = "LOBBY";
    this.tick = 0;
    this.players = new MapSchema<CoopPlayer>();
    this.combat = new CombatState();
  }
}

defineTypes(CoopState, {
  dungeon: "string",
  exploration: "string",
  code: "string",
  leaderId: "string",
  phase: "string",
  tick: "uint32",
  players: { map: CoopPlayer },
  combat: CombatState,
});

export function needsIncompleteConfirmation(connectedCount: number) {
  return connectedCount < PARTY_SIZE;
}

export interface PartySeat {
  name: string;
  roomId: string;
  sessionId: string;
  processId?: string;
  publicAddress?: string;
  reconnectionToken?: string;
  playerId: string;
  code: string;
}

export const islandCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    size: z.union([z.literal(1), z.literal(2), z.literal(4)]),
    wizard: wizardClassSchema,
  }),
  z.strictObject({
    action: z.literal("join"),
    code: teamCodeSchema,
    wizard: wizardClassSchema,
  }),
  z.strictObject({
    action: z.enum(["search", "cancel", "practice", "leave", "return"]),
  }),
  z.strictObject({
    action: z.literal("input"),
    seq: z.int().positive().max(2147483647),
    x: z.number().min(-1).max(1),
    z: z.number().min(-1).max(1),
    ax: z.number().min(-1).max(1),
    az: z.number().min(-1).max(1),
    cast: z.enum(["bolt", "special", "none"]),
    take: z.boolean(),
    jump: z.boolean(),
  }),
]);
export type IslandCommand = z.infer<typeof islandCommand>;
export const bossCommand = z.union([
  z.strictObject({ action: z.enum(["watch", "cancel", "leave"]) }),
  z.strictObject({
    action: z.enum(["queue", "practice"]),
    wizard: wizardClassSchema,
  }),
  islandCommand.options[3],
]);
export type BossCommand = z.infer<typeof bossCommand>;

export const descentCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start"), wizard: wizardClassSchema }),
  z.strictObject({
    action: z.literal("join"),
    wizard: wizardClassSchema,
    code: teamCodeSchema,
  }),
  z.strictObject({ action: z.literal("restart") }),
  z.strictObject({
    action: z.literal("input"),
    input: z.strictObject({
      forward: z.int().min(-1).max(1),
      side: z.int().min(-1).max(1),
      yaw: z.number().finite().min(-3.142).max(3.142),
      pitch: z.number().finite().min(-1).max(1),
      jump: z.boolean(),
      run: z.boolean(),
      skill: z.int().min(-1).max(4),
    }),
  }),
]);
