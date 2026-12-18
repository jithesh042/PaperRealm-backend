<<<<<<< HEAD
=======
import Upload from "../models/Upload.js";
import fs from "fs";
import path from "path";
const BASE_URL = process.env.BASE_URL || "http://localhost:5000";
>>>>>>> 124835e2713683f4e9f5713b91ff4b8d25c27166

import Upload from "../models/Upload.js";
import {
  uploadToCloudinary,
  deleteFromCloudinary,
} from "../utils/cloudinaryUpload.js";

// Validate actual file signatures, not just MIME types
const validateFile = (file, expectedType) => {
  if (!file) return;

  const buffer = file.buffer;

  if (expectedType === "pdf") {
    if (buffer.subarray(0, 5).toString() !== "%PDF-") {
      throw new Error("Invalid PDF file");
    }
    return;
  }

  const isJpeg =
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  const isPng =
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );

  if (!isJpeg && !isPng) {
    throw new Error("Invalid image file");
  }
};

const cleanupCloudinary = async (files) => {
  await Promise.allSettled(
    files.filter(Boolean).map((file) =>
      deleteFromCloudinary(file.publicId)
    )
  );
};

// CREATE UPLOAD
export const createUpload = async (req, res) => {
  const uploadedFiles = [];

  try {
    const { type, title, genres, author, description } = req.body;

    if (!type || !title) {
      return res.status(400).json({
        message: "Type and title are required",
      });
    }

    if (!["manga", "manhwa", "novel"].includes(type)) {
      return res.status(400).json({
        message: "Invalid upload type",
      });
    }

    const imageFile = req.files?.image?.[0];
    const chapterFile = req.files?.chapter?.[0];

    if (!imageFile || !chapterFile) {
      return res.status(400).json({
        message: "Cover image and first chapter PDF are required",
      });
    }

    validateFile(imageFile, "image");
    validateFile(chapterFile, "pdf");

    // Upload cover image
    const coverResult = await uploadToCloudinary(
      imageFile,
      "paperrealm/covers"
    );

    uploadedFiles.push({
      publicId: coverResult.public_id,
    });

    // Upload first chapter PDF
    const chapterResult = await uploadToCloudinary(
      chapterFile,
      "paperrealm/chapters"
    );

    uploadedFiles.push({
      publicId: chapterResult.public_id,
    });

    // Save URLs and public IDs in MongoDB
    const newUpload = await Upload.create({
      user: req.user._id,
      type,
      title,
      genres: genres
        ? genres.split(",").map((g) => g.trim()).filter(Boolean)
        : [],
      author,
      description,

      image: coverResult.secure_url,
      imagePublicId: coverResult.public_id,

      chapters: [
        {
          chapterNumber: 1,
          chapterTitle: title,
          pdfFile: chapterResult.secure_url,
          pdfPublicId: chapterResult.public_id,
        },
      ],
    });

    res.status(201).json(newUpload);

  } catch (err) {
    await cleanupCloudinary(uploadedFiles);

    console.error("Create upload error:", err);

    res.status(500).json({
      message: err.message,
    });
  }
};

// ADD CHAPTER
export const addChapter = async (req, res) => {
  const uploadedFiles = [];

  try {
    const { chapterNumber, chapterTitle } = req.body;

    const number = Number(chapterNumber);

    if (!Number.isInteger(number) || number < 1 || !chapterTitle) {
      return res.status(400).json({
        message: "Valid chapter number and title are required",
      });
    }

    const upload = await Upload.findById(req.params.id);

    if (!upload) {
      return res.status(404).json({
        message: "Upload not found",
      });
    }

    if (upload.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: "Not authorized",
      });
    }

    if (
      upload.chapters.some(
        (chapter) => chapter.chapterNumber === number
      )
    ) {
      return res.status(400).json({
        message: "Chapter number already exists",
      });
    }

    const pdfFile = req.files?.pdfFile?.[0];
    const imageFile = req.files?.image?.[0];

    if (!pdfFile) {
      return res.status(400).json({
        message: "Chapter PDF is required",
      });
    }

    validateFile(pdfFile, "pdf");

    if (imageFile) {
      validateFile(imageFile, "image");
    }

    // Upload PDF
    const pdfResult = await uploadToCloudinary(
      pdfFile,
      "paperrealm/chapters"
    );

    uploadedFiles.push({
      publicId: pdfResult.public_id,
    });

    // Upload optional chapter image
    let imageResult = null;

    if (imageFile) {
      imageResult = await uploadToCloudinary(
        imageFile,
        "paperrealm/chapter-images"
      );

      uploadedFiles.push({
        publicId: imageResult.public_id,
      });
    }

    upload.chapters.push({
      chapterNumber: number,
      chapterTitle,

      pdfFile: pdfResult.secure_url,
      pdfPublicId: pdfResult.public_id,

      image: imageResult?.secure_url,
      imagePublicId: imageResult?.public_id,
    });

    await upload.save();

    res.status(201).json(upload);

  } catch (err) {
    await cleanupCloudinary(uploadedFiles);

    console.error("Add chapter error:", err);

    res.status(500).json({
      message: err.message,
    });
  }
};

// GET USER UPLOADS
export const getUserUploads = async (req, res) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({
        message: "Not authorized",
      });
    }

    const uploads = await Upload.find({
      user: req.user._id,
    }).sort({ createdAt: -1 });

    res.json(uploads);

  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// GET ALL UPLOADS
export const getAllUploads = async (req, res) => {
  try {
    const { type, genres } = req.query;

    const filter = {};

    if (type) filter.type = type;

    if (genres) {
      filter.genres = {
        $in: genres.split(","),
      };
    }

    const uploads = await Upload.find(filter)
      .populate("user", "name")
      .sort({ createdAt: -1 });

    res.json(uploads);

  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// GET LATEST UPLOADS
export const getLatestUploads = async (req, res) => {
  try {
    const oneWeekAgo = new Date();

    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const uploads = await Upload.find({
      createdAt: { $gte: oneWeekAgo },
    })
      .sort({ createdAt: -1 })
      .populate("user", "name");

    res.json(uploads);

  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// GET TOP RATED UPLOADS
export const getTopRatedUploads = async (req, res) => {
  try {
    const uploads = await Upload.aggregate([
      {
        $addFields: {
          avgRating: {
            $avg: "$ratings.rate",
          },
        },
      },
      {
        $sort: {
          avgRating: -1,
        },
      },
      {
        $limit: 10,
      },
    ]);

    res.json(uploads);

  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// GET UPLOAD BY ID
export const getUploadById = async (req, res) => {
  try {
    const upload = await Upload.findById(req.params.id)
      .populate("user", "name")
      .lean();

    if (!upload) {
      return res.status(404).json({
        message: "Upload not found",
      });
    }

    res.json(upload);

  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// GET CHAPTER BY NUMBER
export const getChapterByNumber = async (req, res) => {
  try {
    const { id, number } = req.params;

    const upload = await Upload.findById(id).lean();

    if (!upload) {
      return res.status(404).json({
        message: "Upload not found",
      });
    }

    const chapter = upload.chapters.find(
      (c) => c.chapterNumber === Number(number)
    );

    if (!chapter) {
      return res.status(404).json({
        message: "Chapter not found",
      });
    }

    res.json(chapter);

  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// DELETE COMPLETE UPLOAD
export const deleteUpload = async (req, res) => {
  try {
    const upload = await Upload.findById(req.params.id);

    if (!upload) {
      return res.status(404).json({
        message: "Upload not found",
      });
    }

    if (upload.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: "Not authorized",
      });
    }

    const publicIds = [
      upload.imagePublicId,
      ...upload.chapters.flatMap((chapter) => [
        chapter.pdfPublicId,
        chapter.imagePublicId,
      ]),
    ].filter(Boolean);

    // Delete Cloudinary files
    const deletionResults = await Promise.allSettled(
      publicIds.map((publicId) =>
        deleteFromCloudinary(publicId)
      )
    );

    const failedDeletions = deletionResults.filter(
      (result) => result.status === "rejected"
    );

    if (failedDeletions.length) {
      console.error(
        "Some Cloudinary files could not be deleted:",
        failedDeletions
      );
    }

    await upload.deleteOne();

    res.json({
      message: "Upload deleted successfully",
      cloudinaryDeleted: publicIds.length - failedDeletions.length,
    });

  } catch (err) {
    console.error("Delete upload error:", err);

    res.status(500).json({
      message: err.message,
    });
  }
};

// DELETE SINGLE CHAPTER
export const deleteChapter = async (req, res) => {
  try {
    const { uploadId, chapterId } = req.params;

    const upload = await Upload.findById(uploadId);

    if (!upload) {
      return res.status(404).json({
        message: "Upload not found",
      });
    }

    if (upload.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: "Not authorized",
      });
    }

    const chapter = upload.chapters.id(chapterId);

    if (!chapter) {
      return res.status(404).json({
        message: "Chapter not found",
      });
    }

    // Delete PDF and optional image from Cloudinary
    const publicIds = [
      chapter.pdfPublicId,
      chapter.imagePublicId,
    ].filter(Boolean);

    const deletionResults = await Promise.allSettled(
      publicIds.map((publicId) =>
        deleteFromCloudinary(publicId)
      )
    );

    const failedDeletions = deletionResults.filter(
      (result) => result.status === "rejected"
    );

    if (failedDeletions.length) {
      console.error("Some chapter files could not be deleted:", failedDeletions);

      return res.status(502).json({
        message: "Could not delete all chapter files from Cloudinary",
      });
    }

    chapter.deleteOne();

    await upload.save();

    res.json({
      message: "Chapter deleted successfully",
    });

  } catch (err) {
    console.error("Delete chapter error:", err);

    res.status(500).json({
      message: err.message,
    });
  }
};
