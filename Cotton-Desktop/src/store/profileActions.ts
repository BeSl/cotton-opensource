import { mapUserToCurrentUser, mapUserToProfileUser } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend } from "../services/backend";
import type { ChatActionContext, ChatActionSlice } from "./types";

export function createProfileActions({ set, get }: ChatActionContext): ChatActionSlice<
  "toggleProfile" | "closeProfile" | "openUserProfile" | "updateProfile" | "uploadAvatar"
> {
  return {
    toggleProfile: () =>
      set((state) => ({
        isProfileOpen: !state.isProfileOpen,
        selectedProfile: state.currentUser
          ? {
              id: state.currentUser.id,
              username: state.currentUser.username,
              email: state.currentUser.email,
              displayName: state.currentUser.displayName,
              avatarUrl: state.currentUser.avatarUrl,
              avatarPreviewUrl: state.currentUser.avatarPreviewUrl,
              bio: state.currentUser.bio,
              accentColor: state.currentUser.accentColor,
            }
          : state.selectedProfile,
        profileMode: "self",
      })),
    closeProfile: () => set({ isProfileOpen: false, profileMode: "self" }),
    openUserProfile: async (userId) => {
      const { token, currentUser, chats, language } = get();
      if (!token) return;

      if (currentUser && userId === currentUser.id) {
        set({
          isProfileOpen: true,
          profileMode: "self",
          selectedProfile: {
            id: currentUser.id,
            username: currentUser.username,
            email: currentUser.email,
            displayName: currentUser.displayName,
            avatarUrl: currentUser.avatarUrl,
            avatarPreviewUrl: currentUser.avatarPreviewUrl,
            bio: currentUser.bio,
            accentColor: currentUser.accentColor,
          },
        });
        return;
      }

      const chatContact = chats.find((chat) => chat.contact.id === userId)?.contact;
      set({
        isProfileOpen: true,
        profileMode: "user",
        selectedProfile: {
          id: userId,
          username: chatContact?.username ?? "user",
          email: null,
          displayName: chatContact?.name ?? null,
          avatarUrl: chatContact?.avatarUrl ?? null,
          avatarPreviewUrl: null,
          bio: chatContact?.bio ?? null,
          accentColor: null,
        },
      });

      try {
        const user = await backend.getUserById(token, userId);
        set({
          isProfileOpen: true,
          profileMode: "user",
          selectedProfile: mapUserToProfileUser(user, backend.resolveMediaUrl),
        });
      } catch (error) {
        set({
          authError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
      }
    },
    updateProfile: async (payload) => {
      const { token, language } = get();
      if (!token) return;

      set({ isProfileSaving: true, authError: null });
      try {
        const user = await backend.updateCurrentUser(token, {
          display_name: payload.displayName.trim() || null,
          bio: payload.bio.trim() || null,
          accent_color: payload.accentColor.trim() || null,
        });
        const currentPreviewUrl = get().currentUser?.avatarPreviewUrl ?? null;
        set({
          currentUser: {
            ...mapUserToCurrentUser(user, backend.resolveMediaUrl),
            avatarPreviewUrl: currentPreviewUrl,
          },
          selectedProfile:
            get().profileMode === "self"
              ? {
                  ...mapUserToProfileUser(user, backend.resolveMediaUrl),
                  avatarPreviewUrl: currentPreviewUrl,
                }
              : get().selectedProfile,
          isProfileSaving: false,
        });
      } catch (error) {
        set({
          isProfileSaving: false,
          authError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.profileUpdateFailed"),
        });
      }
    },
    uploadAvatar: async (file) => {
      const { token, language } = get();
      if (!token) return;

      const previewUrl = URL.createObjectURL(file);
      set((state) => ({
        currentUser: state.currentUser
          ? {
              ...state.currentUser,
              avatarPreviewUrl: previewUrl,
            }
          : state.currentUser,
      }));

      set({ isProfileSaving: true, authError: null });
      try {
        const user = await backend.uploadAvatar(token, file);
        set({
          currentUser: {
            ...mapUserToCurrentUser(user, backend.resolveMediaUrl),
            avatarPreviewUrl: null,
          },
          selectedProfile:
            get().profileMode === "self"
              ? {
                  ...mapUserToProfileUser(user, backend.resolveMediaUrl),
                  avatarPreviewUrl: null,
                }
              : get().selectedProfile,
          isProfileSaving: false,
          chats: get().chats.map((chat) =>
            chat.contact.id === user.id
              ? {
                  ...chat,
                  contact: {
                    ...chat.contact,
                    avatarUrl: backend.resolveMediaUrl(user.avatar_url),
                  },
                }
              : chat,
          ),
        });
        URL.revokeObjectURL(previewUrl);
      } catch (error) {
        set({
          isProfileSaving: false,
          authError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.avatarUploadFailed"),
        });
      }
    },
  };
}
