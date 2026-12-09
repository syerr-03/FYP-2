import { getAuth } from "firebase/auth";

const API_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

export async function apiFetch(path) {
  const user = getAuth().currentUser;

  if (!user) {
    throw new Error("User not authenticated");
  }

  const token = await user.getIdToken();

  return fetch(`${API_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}