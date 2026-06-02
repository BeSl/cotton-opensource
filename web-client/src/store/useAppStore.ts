import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User, Room, Message, PreferencesState, AppTheme, AppDensity, ProfileLink } from "../types/models";

interface AuthState {
  token: string | null;
  user: User | null;
  bannerUrl: string | null;
  profileLinks: ProfileLink[];
  hasHydrated: boolean;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User) => void;
  setBannerUrl: (url: string | null) => void;
  setProfileLinks: (links: ProfileLink[]) => void;
  setHasHydrated: (hydrated: boolean) => void;
  clearAuth: () => void;
}

interface RoomsState {
  rooms: Room[];
  currentRoomId: string | null;
  setRooms: (rooms: Room[]) => void;
  addRoom: (room: Room) => void;
  setCurrentRoom: (roomId: string | null) => void;
}

interface MessagesState {
  messagesByRoom: Record<string, Message[]>;
  addMessage: (roomId: string, message: Message) => void;
  setMessages: (roomId: string, messages: Message[]) => void;
}

interface ConnectionState {
  isConnected: boolean;
  setConnected: (connected: boolean) => void;
}

interface PreferencesActions {
  preferences: PreferencesState;
  setTheme: (theme: AppTheme) => void;
  setDensity: (density: AppDensity) => void;
  setDesktopNotifications: (enabled: boolean) => void;
  setMessagePreviews: (enabled: boolean) => void;
  setPresenceVisibility: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setEnterToSend: (enabled: boolean) => void;
  setSelectedInputDeviceId: (deviceId: string | null) => void;
}

interface ReadMarkersState {
  localLastReadAtByRoom: Record<string, string>;
  setLocalLastReadAt: (roomId: string, iso: string) => void;
}

type AppStore = AuthState & RoomsState & MessagesState & ConnectionState & PreferencesActions & ReadMarkersState;

export const useAppStore = create<AppStore>()(
  persist(
    (set) => ({
      // Auth
      token: null,
      user: null,
      bannerUrl: null,
      profileLinks: [],
      hasHydrated: false,
      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      setBannerUrl: (url) => set({ bannerUrl: url }),
      setProfileLinks: (links) => set({ profileLinks: links }),
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
      clearAuth: () => set({ token: null, user: null, bannerUrl: null, profileLinks: [], rooms: [], currentRoomId: null, messagesByRoom: {} }),

      // Rooms
      rooms: [],
      currentRoomId: null,
      setRooms: (rooms) => set({ rooms }),
      addRoom: (room) => set((state) => ({ rooms: [...state.rooms, room] })),
      setCurrentRoom: (roomId) => set({ currentRoomId: roomId }),

      // Messages
      messagesByRoom: {},
      addMessage: (roomId, message) =>
        set((state) => ({
          messagesByRoom: {
            ...state.messagesByRoom,
            [roomId]: [...(state.messagesByRoom[roomId] || []), message],
          },
        })),
      setMessages: (roomId, messages) =>
        set((state) => ({
          messagesByRoom: {
            ...state.messagesByRoom,
            [roomId]: messages,
          },
        })),

      // Connection
      isConnected: false,
      setConnected: (connected) => set({ isConnected: connected }),

      preferences: {
        theme: "night",
        density: "compact",
        desktopNotifications: true,
        messagePreviews: true,
        presenceVisibility: true,
        reducedMotion: false,
        enterToSend: true,
        selectedInputDeviceId: null,
      },
      setTheme: (theme) => set((state) => ({ preferences: { ...state.preferences, theme } })),
      setDensity: (density) => set((state) => ({ preferences: { ...state.preferences, density } })),
      setDesktopNotifications: (enabled) =>
        set((state) => ({ preferences: { ...state.preferences, desktopNotifications: enabled } })),
      setMessagePreviews: (enabled) =>
        set((state) => ({ preferences: { ...state.preferences, messagePreviews: enabled } })),
      setPresenceVisibility: (enabled) =>
        set((state) => ({ preferences: { ...state.preferences, presenceVisibility: enabled } })),
      setReducedMotion: (enabled) =>
        set((state) => ({ preferences: { ...state.preferences, reducedMotion: enabled } })),
      setEnterToSend: (enabled) =>
        set((state) => ({ preferences: { ...state.preferences, enterToSend: enabled } })),
      setSelectedInputDeviceId: (deviceId) =>
        set((state) => ({ preferences: { ...state.preferences, selectedInputDeviceId: deviceId } })),

      localLastReadAtByRoom: {},
      setLocalLastReadAt: (roomId, iso) =>
        set((state) => ({
          localLastReadAtByRoom: { ...state.localLastReadAtByRoom, [roomId]: iso },
        })),
    }),
    {
      name: "cotton-storage",
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        bannerUrl: state.bannerUrl,
        profileLinks: state.profileLinks,
        preferences: state.preferences,
        localLastReadAtByRoom: state.localLastReadAtByRoom,
      }),
    }
  )
);
