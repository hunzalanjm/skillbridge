"use client";

import { setAccountActive } from "@/lib/admin/actions";

export function AccountStatusButton({userId,active,disabled=false}:{userId:string;active:boolean;disabled?:boolean}){return <form action={setAccountActive} onSubmit={event=>{if(!window.confirm(active?"Deactivate this account? The user will lose application access until it is activated again.":"Activate this account?"))event.preventDefault();}}><input type="hidden" name="user_id" value={userId}/><input type="hidden" name="active" value={String(!active)}/><button className="button button-outline" disabled={disabled}>{active?"Deactivate account":"Activate account"}</button></form>;}
