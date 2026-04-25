import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import adminRouter from "./admin";
import classesRouter from "./classes";
import subjectsRouter from "./subjects";
import tasksRouter from "./tasks";
import extrasRouter from "./extras";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(adminRouter);
router.use(classesRouter);
router.use(subjectsRouter);
router.use(tasksRouter);
router.use(extrasRouter);

export default router;
