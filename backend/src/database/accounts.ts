import type { ClientSession, Db } from "mongodb";
import type { PushSubscription } from "web-push";
import type { User } from "@shared/types";

export type Device = { device: string; subscription: PushSubscription };
type Credentials = { _id: string; password?: string; inviteHash?: string; expires?: Date };
type Session = { _id: string; userId: string; expires: Date; push?: Device };

export function accountStore(db: Db, session: ClientSession) {
  const options = { session };
  const users = db.collection<User & { _id: string }>("tf_users");
  const credentials = db.collection<Credentials>("tf_credentials");
  // Pending hashes are never part of a workspace snapshot or a sync response.
  const pending = db.collection<{ _id: string; password: string }>("tf_registrationPasswords");
  const sessions = db.collection<Session>("tf_sessions");
  const attempts = db.collection<{ _id: string; since: Date; attempts: number }>("tf_attempts");
  return {
    async saveRegistrationPassword(id: string, password: string) {
      await pending.insertOne({ _id: id, password }, options);
    },
    async registrationPassword(id: string) {
      return (await pending.findOne({ _id: id }, options))?.password;
    },
    async removeRegistrationPassword(id: string) {
      return (await pending.findOneAndDelete({ _id: id }, options))?.password;
    },
    async actor(hash: string) {
      const active = await sessions.findOne(
        { _id: hash, expires: { $gt: new Date() } },
        { session, projection: { userId: 1 } },
      );
      if (!active) return;
      const user = await users.findOne({ _id: active.userId, status: "active" }, { session, projection: { _id: 1 } });
      return user?._id;
    },
    async invite(id: string, inviteHash: string, expires: Date) {
      if ((await credentials.findOne({ _id: id }, options))?.password) return false;
      await credentials.updateOne({ _id: id }, { $set: { inviteHash, expires } }, { session, upsert: true });
      return true;
    },
    async activate(id: string, inviteHash: string, password: string) {
      const result = await credentials.updateOne(
        { _id: id, inviteHash, expires: { $gt: new Date() }, password: { $exists: false } },
        { $set: { password }, $unset: { inviteHash: "", expires: "" } },
        options,
      );
      return !!result.matchedCount;
    },
    async createPassword(id: string, password: string) {
      await credentials.insertOne({ _id: id, password }, options);
    },
    async resetAdminPassword(email: string, hash: string, emailHash: string) {
      const admin = await users.findOne(
        { email, role: "super_admin", status: "active" },
        { session, projection: { _id: 1 } },
      );
      if (!admin) return false;
      const updated = await credentials.updateOne(
        { _id: admin._id, password: { $exists: true } },
        { $set: { password: hash }, $unset: { inviteHash: "", expires: "" }, $currentDate: { revokedAt: true } },
        options,
      );
      if (!updated.matchedCount) return false;
      await sessions.deleteMany({ userId: admin._id }, options);
      await attempts.deleteOne({ _id: emailHash }, options);
      return true;
    },
    async login(email: string) {
      const user = await users.findOne({ email, status: "active" }, { session, projection: { _id: 1, role: 1 } });
      if (!user) return;
      // Concurrent revocation must conflict with issuing a new session.
      const account = await credentials.findOneAndUpdate(
        { _id: user._id, password: { $exists: true } },
        { $currentDate: { lastLogin: true } },
        options,
      );
      if (account?.password) return { userId: user._id, role: user.role, password: account.password };
    },
    async countAttempt(emailHash: string, since: Date) {
      const current = await attempts.findOne({ _id: emailHash }, options);
      const next =
        current && current.since >= since
          ? { attempts: current.attempts + 1, since: current.since }
          : { attempts: 1, since: new Date() };
      await attempts.updateOne({ _id: emailHash }, { $set: next }, { session, upsert: true });
      return next.attempts;
    },
    async startSession(hash: string, userId: string, expires: Date, emailHash: string) {
      await attempts.deleteOne({ _id: emailHash }, options);
      await sessions.insertOne({ _id: hash, userId, expires }, options);
    },
    async endSession(hash: string) {
      await sessions.deleteOne({ _id: hash }, options);
    },
    async revokeUser(id: string, removePassword: boolean) {
      await sessions.deleteMany({ userId: id }, options);
      if (removePassword) await credentials.deleteOne({ _id: id }, options);
      else
        await credentials.updateOne(
          { _id: id },
          { $unset: { inviteHash: "", expires: "" }, $currentDate: { revokedAt: true } },
          options,
        );
    },
    async sessionPush(hash: string) {
      return (await sessions.findOne({ _id: hash }, { session, projection: { push: 1 } }))?.push;
    },
    async hasPushEndpoint(endpoint: string) {
      return !!(await sessions.findOne(
        { "push.subscription.endpoint": endpoint, expires: { $gt: new Date() } },
        { session, projection: { _id: 1 } },
      ));
    },
    async setPush(hash: string, push?: Device) {
      if (push)
        await sessions.updateOne({ "push.device": push.device, _id: { $ne: hash } }, { $unset: { push: "" } }, options);
      await sessions.updateOne({ _id: hash }, push ? { $set: { push } } : { $unset: { push: "" } }, options);
    },
    async pushTargets(ids: string[]) {
      const matches = await sessions
        .find(
          { userId: { $in: ids }, expires: { $gt: new Date() }, push: { $exists: true } },
          { session, projection: { push: 1, userId: 1 } },
        )
        .toArray();
      return matches.map(({ userId, push }) => ({ userId, push: push! }));
    },
    async removePush(device: string) {
      await sessions.updateOne({ "push.device": device }, { $unset: { push: "" } }, options);
    },
  };
}
