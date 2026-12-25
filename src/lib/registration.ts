export const MIN_AGE = 18;
export const MIN_PASSWORD = 8;

/** Is someone born on `dob` ("1990-03-14") at least 18 today? */
export function isAdult(dob: string, today = new Date()): boolean {
    const pad = (n: number, length = 2) => String(n).padStart(length, "0");
    const latest = `${pad(today.getFullYear() - MIN_AGE, 4)}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    return dob >= "1900-01-01" && dob <= latest;
}

export interface Registration {
    fullName: string; gender: string; dob: string; referralFound: boolean;
    email: string; password: string; confirm: string;
    pin: string; agreed: boolean;
}
export type RegistrationField = "fullName" | "gender" | "dob" | "referral" | "email" | "password" | "confirm" | "pin" | "agreement";

/** What each of the three parts of the form still needs, in the order shown. */
export function stillNeeded(r: Registration, today = new Date()): [details: RegistrationField[], login: RegistrationField[], security: RegistrationField[]] {
    const need = (checks: [RegistrationField, boolean][]) => checks.filter(([, ok]) => !ok).map(([field]) => field);
    return [
        need([["fullName", !!r.fullName.trim()], ["gender", !!r.gender], ["dob", isAdult(r.dob, today)], ["referral", r.referralFound]]),
        need([["email", /^\S+@\S+\.\S+$/.test(r.email)], ["password", r.password.length >= MIN_PASSWORD], ["confirm", !!r.confirm && r.confirm === r.password]]),
        need([["pin", /^\d{6}$/.test(r.pin)], ["agreement", r.agreed]]),
    ];
}
