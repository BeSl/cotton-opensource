import { useEffect, useRef, useState } from "react";
import { backend } from "../services/backend";
import type { User } from "../types/models";

interface UseUserSearchOptions {
  query: string;
  token: string;
  currentUserId: string;
  onUsersLoaded?: (users: User[]) => void;
}

export function useUserSearch({ query, token, currentUserId, onUsersLoaded }: UseUserSearchOptions) {
  const [searchUsers, setSearchUsers] = useState<User[]>([]);
  const [searchUsersLoading, setSearchUsersLoading] = useState(false);
  const onUsersLoadedRef = useRef(onUsersLoaded);

  useEffect(() => {
    onUsersLoadedRef.current = onUsersLoaded;
  }, [onUsersLoaded]);

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 2) {
      setSearchUsers([]);
      setSearchUsersLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearchUsersLoading(true);
      try {
        const foundUsers = await backend.getUsers(token, trimmedQuery);
        onUsersLoadedRef.current?.(foundUsers);
        setSearchUsers(foundUsers.filter((candidate) => candidate.id !== currentUserId));
      } finally {
        setSearchUsersLoading(false);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [currentUserId, query, token]);

  return {
    searchUsers,
    searchUsersLoading,
  };
}
