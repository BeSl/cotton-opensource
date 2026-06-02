import { mapUserToCurrentUser, mapUserToProfileUser } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend } from "../services/backend";
import { enqueueProfile } from "../services/jobQueue";
import { tauriBackend } from "../services/tauriBackend";
import { tauriUpload } from "../services/tauriUpload";
import type { ChatActionContext, ChatActionSlice } from "./types";

export function createProfileActions({ set, get }: ChatActionContext): ChatActionSlice<
  "openSettings" | "closeSettings" | "closeProfile" | "openUserProfile" | "openUserProfileByUsername" | "updateProfile" | "uploadAvatar"
> {
  let profileRequestId = 0;

  return {
    openSettings: () => set({ isSettingsOpen: true, isProfileOpen: false, profileMode: "self" }),
    closeSettings: () => set({ isSettingsOpen: false }),
    closeProfile: () => set({ isProfileOpen: false, profileMode: "self", selectedProfile: null }),
    openUserProfileByUsername: async (username: string) => {
      const requestId = ++profileRequestId;
      const { token, currentUser, chats, language } = get();
      if (!token) return;

      // Check if it's current user
      if (currentUser && username.toLowerCase() === currentUser.username.toLowerCase()) {
        set({ isSettingsOpen: true, isProfileOpen: false, profileMode: "self" });
        return;
      }

      // Try to find in existing chats
      const chatContact = chats.find((chat) => chat.contact.username?.toLowerCase() === username.toLowerCase())?.contact;
      
      if (chatContact) {
        set({
          isSettingsOpen: false,
          isProfileOpen: true,
          profileMode: "user",
          selectedProfile: {
            id: chatContact.id,
            username: chatContact.username ?? username,
            email: null,
            displayName: chatContact.name ?? null,
            avatarUrl: chatContact.avatarUrl ?? null,
            avatarPreviewUrl: null,
            bio: chatContact.bio ?? null,
            accentColor: null,
          },
        });

        try {
          const user = await enqueueProfile(`load-profile:${chatContact.id}`, () => tauriBackend.getUserById(token, chatContact.id));
          if (requestId !== profileRequestId) return;
          set({
            isSettingsOpen: false,
            isProfileOpen: true,
            profileMode: "user",
            selectedProfile: mapUserToProfileUser(user, backend.resolveMediaUrl),
          });
        } catch (error) {
          // Keep the contact info if API fails
        }
      } else {
        // User not found in chats, show error or search
        set({
          authError: translate(language, "errors.userNotFound"),
        });
      }
    },
    openUserProfile: async (userId) => {
      const requestId = ++profileRequestId;
      const { token, currentUser, chats, language } = get();
      if (!token) return;

      if (currentUser && userId === currentUser.id) {
        set({ isSettingsOpen: true, isProfileOpen: false, profileMode: "self" });
        return;
      }

      const chatContact = chats.find((chat) => chat.contact.id === userId)?.contact;
      set({
        isSettingsOpen: false,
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
        const user = await enqueueProfile(`load-profile:${userId}`, () => tauriBackend.getUserById(token, userId));
        if (requestId !== profileRequestId) return;
        set({
          isSettingsOpen: false,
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
        const user = await enqueueProfile("update-current-user", () =>
          tauriBackend.updateCurrentUser(token, {
            display_name: payload.displayName.trim() || null,
            bio: payload.bio.trim() || null,
            accent_color: payload.accentColor.trim() || null,
          }),
        );
        const currentPreviewUrl = get().currentUser?.avatarPreviewUrl ?? null;
        const previousAvatarUrl = get().currentUser?.avatarUrl ?? null;
        const mappedCurrentUser = mapUserToCurrentUser(user, backend.resolveMediaUrl);
        const mappedProfileUser = mapUserToProfileUser(user, backend.resolveMediaUrl);
        set({
          currentUser: {
            ...mappedCurrentUser,
            avatarUrl: mappedCurrentUser.avatarUrl ?? previousAvatarUrl,
            avatarPreviewUrl: currentPreviewUrl,
          },
          selectedProfile:
            get().profileMode === "self"
              ? {
                  ...mappedProfileUser,
                  avatarUrl: mappedProfileUser.avatarUrl ?? previousAvatarUrl,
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
        const user = await enqueueProfile("upload-avatar", () => tauriUpload.uploadAvatar(token, file));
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
