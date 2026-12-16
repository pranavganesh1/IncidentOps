import m, { Schema } from "mongoose";
import { levels, states } from "../../shared/src/contracts";
const ref = { type: Schema.Types.ObjectId, ref: "User" };
export const User = m.model(
  "User",
  new Schema(
    {
      name: {
        type: String,
        required: true,
        trim: true,
        minlength: 2,
        maxlength: 80,
      },
      email: {
        type: String,
        lowercase: true,
        trim: true,
        required: true,
        unique: true,
      },
      passwordHash: { type: String, required: true, select: false },
      role: { type: String, enum: ["admin", "member"], default: "member" },
    },
    { timestamps: true },
  ),
);
const event = new Schema({
  actorId: { ...ref, required: true },
  kind: {
    type: String,
    enum: ["created", "edited", "assigned", "status", "comment"],
    required: true,
  },
  at: { type: Date, default: Date.now },
  text: { type: String, maxlength: 2000 },
  changes: [String],
});
const schema = new Schema(
  {
    title: { type: String, required: true, minlength: 3, maxlength: 160 },
    description: { type: String, required: true, maxlength: 5000 },
    severity: { type: String, enum: levels, required: true },
    status: { type: String, enum: states, default: "Open" },
    reporterId: { ...ref, required: true },
    assigneeId: { ...ref, default: null },
    resolvedAt: { type: Date, default: null },
    events: [event],
    version: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);
schema.index({ updatedAt: -1, _id: -1 });
schema.index({ status: 1, severity: 1 });
schema.index({ assigneeId: 1, updatedAt: -1 });
schema.index({ title: "text", description: "text" });
export const Incident = m.model("Incident", schema);
export async function connect(uri: string) {
  await m.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await m.connection.db!.admin().ping();
  await Promise.all([User.init(), Incident.init()]);
}
