import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { upload } from "../middleware/uploadMiddleware.js";
import {
  createUpload,
  getAllUploads,
  getLatestUploads,
  getTopRatedUploads,
  getUploadById,
  getUserUploads,
  getChapterByNumber,
  addChapter,
  deleteUpload,
  deleteChapter,
} from "../controllers/uploadController.js";

const router = express.Router();

// Upload creation
router.post(
  "/",
  protect,
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "chapter", maxCount: 1 },
  ]),
  createUpload
);

// Add chapter
router.post(
  "/:id/chapter",
  protect,
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "pdfFile", maxCount: 1 },
  ]),
  addChapter
);

router.get("/", getAllUploads);
router.get("/my-uploads", protect, getUserUploads);
router.get("/latest", getLatestUploads);
router.get("/top", getTopRatedUploads);
router.get("/:id", getUploadById);
router.get("/:id/chapter/:number", getChapterByNumber);
router.delete("/:id", protect, deleteUpload);
router.delete("/:uploadId/chapter/:chapterId", protect, deleteChapter);

export default router;
