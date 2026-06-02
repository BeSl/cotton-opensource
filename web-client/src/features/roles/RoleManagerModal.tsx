import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import styles from "./RoleManagerModal.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { XIcon, PlusIcon, ShieldIcon, SettingsIcon } from "../../assets/icons";
import { useServerRolesStore, type Permission, PERMISSION_LABELS, ROLE_PERMISSIONS } from "../../store/useServerRolesStore";
import type { Room, RoomMemberProfile } from "../../types/models";
import { initials, resolveMediaUrl } from "../../utils/media";

interface RoleManagerModalProps {
  open: boolean;
  onClose: () => void;
  server: Room | null;
  currentUserId: string;
}

export function RoleManagerModal({ open, onClose, server, currentUserId }: RoleManagerModalProps) {
  const rolesByServer = useServerRolesStore((state) => state.rolesByServer);
  const memberRolesByServer = useServerRolesStore((state) => state.memberRolesByServer);
  const initDefaultRoles = useServerRolesStore((state) => state.initDefaultRoles);
  const addRole = useServerRolesStore((state) => state.addRole);
  const updateRole = useServerRolesStore((state) => state.updateRole);
  const deleteRole = useServerRolesStore((state) => state.deleteRole);
  const setMemberRole = useServerRolesStore((state) => state.setMemberRole);

  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);

  if (!open || !server) return null;

  const serverId = server.id;
  initDefaultRoles(serverId);

  const roles = rolesByServer[serverId] || [];
  const memberAssignments = memberRolesByServer[serverId] || {};
  const allMembers = server.participants || [];
  const isOwner = server.creator_id === currentUserId;
  const canManageRoles = isOwner;

  const editingRole = editingRoleId ? roles.find((r) => r.id === editingRoleId) ?? null : null;

  const membersByRoleId = useMemo(() => {
    const map: Record<string, RoomMemberProfile[]> = {};
    roles.forEach((r) => { map[r.id] = []; });
    map["__unassigned"] = [];
    allMembers.forEach((member) => {
      const roleId = memberAssignments[member.id];
      if (roleId && map[roleId]) {
        map[roleId].push(member);
      } else {
        map["__unassigned"].push(member);
      }
    });
    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => (a.display_name || a.username).localeCompare(b.display_name || b.username));
    });
    return map;
  }, [allMembers, memberAssignments, roles]);

  const sortedRoles = [...roles].sort((a, b) => b.position - a.position);

  return (
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={styles.modal}
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>Roles & permissions</h2>
          <button type="button" className={styles.closeButton} onClick={onClose}>
            <XIcon width={18} height={18} />
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.sidebar}>
            <div className={styles.sidebarLabel}>Roles</div>
            {sortedRoles.map((role) => (
              <button
                key={role.id}
                type="button"
                className={`${styles.roleItem} ${editingRoleId === role.id ? styles.roleItemActive : ""}`}
                onClick={() => setEditingRoleId(role.id)}
              >
                <span className={styles.roleDot} style={{ background: role.color || "var(--text-muted)" }} />
                <span className={styles.roleName}>{role.name}</span>
              </button>
            ))}
            {canManageRoles && (
              <button
                type="button"
                className={styles.addRoleButton}
                onClick={() => {
                  const newRole = {
                    id: `${serverId}-role-${crypto.randomUUID()}`,
                    name: "New role",
                    color: "#a78bfa",
                    permissions: ["send_messages", "voice_talk"],
                    position: (roles.length > 0 ? Math.min(...roles.map((r) => r.position)) : 40) - 10,
                  };
                  addRole(serverId, newRole);
                  setEditingRoleId(newRole.id);
                }}
              >
                <PlusIcon width={14} height={14} />
                Add role
              </button>
            )}
          </div>

          <div className={styles.mainPanel}>
            {editingRole ? (
              <div className={styles.roleEditor}>
                <div className={styles.editorHeader}>
                  <div className={styles.editorTitleRow}>
                    <input
                      className={styles.editorNameInput}
                      value={editingRole.name}
                      onChange={(e) => updateRole(serverId, editingRole.id, { name: e.target.value })}
                      disabled={!canManageRoles}
                    />
                    <input
                      type="color"
                      className={styles.colorPicker}
                      value={editingRole.color || "#a78bfa"}
                      onChange={(e) => updateRole(serverId, editingRole.id, { color: e.target.value })}
                      disabled={!canManageRoles}
                    />
                  </div>
                  {editingRole.name !== "Owner" && canManageRoles && (
                    <button
                      type="button"
                      className={styles.deleteRoleButton}
                      onClick={() => { deleteRole(serverId, editingRole.id); setEditingRoleId(null); }}
                    >
                      Delete
                    </button>
                  )}
                </div>

                <div className={styles.permissionsSection}>
                  <div className={styles.sectionLabel}>Permissions</div>
                  <div className={styles.permissionsGrid}>
                    {ROLE_PERMISSIONS.map((perm) => (
                      <label key={perm} className={styles.permissionRow}>
                        <input
                          type="checkbox"
                          className={styles.permissionCheckbox}
                          checked={editingRole.permissions.includes(perm)}
                          disabled={!canManageRoles || editingRole.name === "Owner"}
                          onChange={() => {
                            const next = editingRole.permissions.includes(perm)
                              ? editingRole.permissions.filter((p) => p !== perm)
                              : [...editingRole.permissions, perm];
                            updateRole(serverId, editingRole.id, { permissions: next });
                          }}
                        />
                        <span>{PERMISSION_LABELS[perm as Permission] || perm}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className={styles.membersSection}>
                  <div className={styles.sectionLabel}>Members with this role</div>
                  <div className={styles.memberList}>
                    {(membersByRoleId[editingRole.id] || []).length === 0 ? (
                      <div className={styles.emptyMembers}>No members assigned</div>
                    ) : (
                      (membersByRoleId[editingRole.id] || []).map((member) => (
                        <div key={member.id} className={styles.memberRow}>
                          <div className={styles.memberAvatar}>
                            <SafeImage
                              src={resolveMediaUrl(member.avatar_url) ?? undefined}
                              alt={member.display_name || member.username}
                              fallback={initials(member.display_name || member.username)}
                            />
                          </div>
                          <div className={styles.memberName}>
                            <span style={{ color: editingRole.color || undefined }}>
                              {member.display_name || member.username}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                    {canManageRoles && editingRole.name !== "Owner" && (
                      <div className={styles.addMemberRow}>
                        <select
                          className={styles.memberSelect}
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              setMemberRole(serverId, e.target.value, editingRole.id);
                            }
                          }}
                        >
                          <option value="">Assign member...</option>
                          {allMembers
                            .filter((m) => {
                              const existing = memberAssignments[m.id];
                              return existing !== editingRole.id;
                            })
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.display_name || m.username}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className={styles.roleOverview}>
                <div className={styles.overviewHeader}>
                  <ShieldIcon width={24} height={24} />
                  <h3>Roles & permissions</h3>
                </div>
                <p className={styles.overviewText}>
                  Roles let you organize members and grant them permissions.
                  Click a role on the left to edit its permissions and members.
                </p>
                <div className={styles.overviewRoles}>
                  {sortedRoles.map((role) => {
                    const count = (membersByRoleId[role.id] || []).length;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        className={styles.overviewRoleCard}
                        onClick={() => setEditingRoleId(role.id)}
                      >
                        <span className={styles.overviewRoleDot} style={{ background: role.color || "var(--text-muted)" }} />
                        <div className={styles.overviewRoleInfo}>
                          <div className={styles.overviewRoleName}>{role.name}</div>
                          <div className={styles.overviewRoleCount}>{count} member{count !== 1 ? "s" : ""}</div>
                        </div>
                        <SettingsIcon width={14} height={14} className={styles.overviewRoleSettings} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
