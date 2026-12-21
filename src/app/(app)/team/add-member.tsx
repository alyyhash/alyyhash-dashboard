"use client";
import { useActionState } from "react";
import { addMember } from "./actions";

export function AddMember() {
  const [state, action, pending] = useActionState(addMember, null);
  return (
    <form action={action} className="card mb-6 grid gap-3 md:grid-cols-5">
      <input name="name" placeholder="Name" required className="input" />
      <input name="email" type="email" placeholder="Email" required className="input" />
      <input name="password" type="text" placeholder="Starting password (10+ chars)" required minLength={10} className="input" />
      <select name="role" className="input">
        <option value="MANAGER">Manager</option>
        <option value="ADMIN">Admin</option>
      </select>
      <button className="btn" disabled={pending}>Add to team</button>
      {state?.error && <p className="text-sm text-red-700 md:col-span-5">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700 md:col-span-5">{state.ok}</p>}
    </form>
  );
}
