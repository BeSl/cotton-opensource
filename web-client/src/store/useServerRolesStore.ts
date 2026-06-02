import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface ServerRole {
  id: string;
  name: string;
  color: string;
  permissions: string[];
  position: number;
}

export const ROLE_PERMISSIONS = [
  "manage_channels",
  "manage_roles",
  "manage_messages",
  "kick_members",
  "ban_members",
  "send_messages",
  "voice_talk",
  "voice_mute_members",
] as const;

export type Permission = (typeof ROLE_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  manage_channels: "Manage channels",
  manage_roles: "Manage roles",
  manage_messages: "Delete messages",
  kick_members: "Kick members",
  ban_members: "Ban members",
  send_messages: "Send messages",
  voice_talk: "Speak in voice",
  voice_mute_members: "Mute voice members",
};

export const DEFAULT_ROLES: Record<string, Omit<ServerRole, "id">> = {
  owner: { name: "Owner", color: "#ffd700", permissions: [...ROLE_PERMISSIONS], position: 100 },
  admin: { name: "Admin", color: "#ff6b6b", permissions: ["manage_channels", "manage_roles", "manage_messages", "kick_members", "ban_members", "send_messages", "voice_talk", "voice_mute_members"], position: 80 },
  mod: { name: "Mod", color: "#4ecdc4", permissions: ["manage_messages", "kick_members", "send_messages", "voice_talk", "voice_mute_members"], position: 60 },
  member: { name: "Member", color: "", permissions: ["send_messages", "voice_talk"], position: 40 },
};

interface ServerRolesStore {
  rolesByServer: Record<string, ServerRole[]>;
  memberRolesByServer: Record<string, Record<string, string>>;
  initDefaultRoles: (serverId: string) => void;
  setRoles: (serverId: string, roles: ServerRole[]) => void;
  addRole: (serverId: string, role: ServerRole) => void;
  updateRole: (serverId: string, roleId: string, updates: Partial<ServerRole>) => void;
  deleteRole: (serverId: string, roleId: string) => void;
  setMemberRole: (serverId: string, userId: string, roleId: string) => void;
  removeMemberRole: (serverId: string, userId: string) => void;
  getMemberRole: (serverId: string, userId: string) => ServerRole | null;
}

export const useServerRolesStore = create<ServerRolesStore>()(
  persist(
    (set, get) => ({
      rolesByServer: {},
      memberRolesByServer: {},

      initDefaultRoles: (serverId: string) => {
        const existing = get().rolesByServer[serverId];
        if (existing && existing.length > 0) return;
        const roles = Object.entries(DEFAULT_ROLES).map(([key, def]) => ({
          id: `${serverId}-${key}`,
          name: def.name,
          color: def.color,
          permissions: [...def.permissions],
          position: def.position,
        }));
        set((state) => ({
          rolesByServer: { ...state.rolesByServer, [serverId]: roles },
        }));
      },

      setRoles: (serverId, roles) =>
        set((state) => ({ rolesByServer: { ...state.rolesByServer, [serverId]: roles } })),

      addRole: (serverId, role) =>
        set((state) => ({
          rolesByServer: {
            ...state.rolesByServer,
            [serverId]: [...(state.rolesByServer[serverId] || []), role],
          },
        })),

      updateRole: (serverId, roleId, updates) =>
        set((state) => ({
          rolesByServer: {
            ...state.rolesByServer,
            [serverId]: (state.rolesByServer[serverId] || []).map((r) =>
              r.id === roleId ? { ...r, ...updates } : r
            ),
          },
        })),

      deleteRole: (serverId, roleId) =>
        set((state) => ({
          rolesByServer: {
            ...state.rolesByServer,
            [serverId]: (state.rolesByServer[serverId] || []).filter((r) => r.id !== roleId),
          },
        })),

      setMemberRole: (serverId, userId, roleId) =>
        set((state) => ({
          memberRolesByServer: {
            ...state.memberRolesByServer,
            [serverId]: { ...(state.memberRolesByServer[serverId] || {}), [userId]: roleId },
          },
        })),

      removeMemberRole: (serverId, userId) => {
        const current = get().memberRolesByServer[serverId];
        if (!current) return;
        const next = { ...current };
        delete next[userId];
        set((state) => ({
          memberRolesByServer: { ...state.memberRolesByServer, [serverId]: next },
        }));
      },

      getMemberRole: (serverId, userId) => {
        const state = get();
        const roles = state.rolesByServer[serverId] || [];
        const members = state.memberRolesByServer[serverId] || {};
        const roleId = members[userId];
        if (!roleId) return null;
        return roles.find((r) => r.id === roleId) ?? null;
      },
    }),
    {
      name: "cotton-server-roles",
      partialize: (state) => ({
        rolesByServer: state.rolesByServer,
        memberRolesByServer: state.memberRolesByServer,
      }),
    }
  )
);
