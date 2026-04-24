import { Router, type IRouter } from "express";
import { SUBJECTS } from "../lib/subjects";

const router: IRouter = Router();

router.get("/subjects", (_req, res) => {
  res.json(SUBJECTS);
});

export default router;
