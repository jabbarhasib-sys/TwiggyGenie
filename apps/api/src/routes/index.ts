import { Router } from "express";
import { authRouter, resolveUser } from "./auth.js";

const router = Router();

router.use("/auth", authRouter);

// TODO: other routes

export default router;