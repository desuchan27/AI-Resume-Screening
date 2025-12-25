"use client";

import { createJob } from "@/server/job";
import { useState, useEffect } from "react";
import { Input } from "./input";
import { Button } from "../buttons/button";
import {
  Loader2,
  Sparkles,
  Trash2,
  Plus,
  Pencil,
  Check,
  ArrowRight,
  X,
  PlusIcon,
} from "lucide-react";
import {
  TableBody,
  TableContainer,
  TableHeader,
} from "../container/table-container";
import { Tag } from "../ui/tag";
import Separator from "../layout/separator";
import { Switch } from "../buttons/switch";

export function NewJobForm() {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    qualifications: [] as string[],
    mandatoryCriteria: [] as string[],
    softSkills: [] as string[],
    status: "DRAFT" as "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED",
    deadline: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Track if form has any data (unsaved changes)
  useEffect(() => {
    const hasData =
      formData.title.trim() !== "" ||
      formData.description.trim() !== "" ||
      formData.qualifications.length > 0 ||
      formData.mandatoryCriteria.length > 0 ||
      formData.softSkills.length > 0 ||
      formData.deadline !== "";

    setHasUnsavedChanges(hasData && !success);
  }, [formData, success]);

  // Warn user before leaving page with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = ""; // Chrome requires returnValue to be set
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const [qualificationInput, setQualificationInput] = useState("");

  const handleAddQualification = () => {
    if (qualificationInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        qualifications: [...prev.qualifications, qualificationInput.trim()],
      }));
      setQualificationInput("");
    }
  };

  const [editingQualificationIndex, setEditingQualificationIndex] = useState<
    number | null
  >(null);
  const [editingQualificationValue, setEditingQualificationValue] =
    useState("");

  const handleEditQualification = (index: number) => {
    setEditingQualificationIndex(index);
    setEditingQualificationValue(formData.qualifications[index]);
  };

  const handleSaveQualification = (index: number) => {
    if (editingQualificationValue.trim()) {
      setFormData((prev) => ({
        ...prev,
        qualifications: prev.qualifications.map((qual, i) =>
          i === index ? editingQualificationValue.trim() : qual
        ),
      }));
    }
    setEditingQualificationIndex(null);
    setEditingQualificationValue("");
  };

  const handleRemoveQualification = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      qualifications: prev.qualifications.filter((_, i) => i !== index),
    }));
  };

  const handleGenerateAI = () => {
    console.log("Generated with AI! 🤖✨");
  };

  const [mandatoryCriteriaInput, setMandatoryCriteriaInput] = useState("");

  const handleAddMandatoryCriteria = () => {
    if (mandatoryCriteriaInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        mandatoryCriteria: [
          ...prev.mandatoryCriteria,
          mandatoryCriteriaInput.trim(),
        ],
      }));
      setMandatoryCriteriaInput("");
    }
  };

  const handleRemoveMandatoryCriteria = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      mandatoryCriteria: prev.mandatoryCriteria.filter((_, i) => i !== index),
    }));
  };

  const [softSkillInput, setSoftSkillInput] = useState("");

  const handleAddSoftSkill = () => {
    if (softSkillInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        softSkills: [...prev.softSkills, softSkillInput.trim()],
      }));
      setSoftSkillInput("");
    }
  };

  const handleRemoveSoftSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      softSkills: prev.softSkills.filter((_, i) => i !== index),
    }));
  };

  // Edit state for mandatory criteria tags
  const [editingCriteriaIndex, setEditingCriteriaIndex] = useState<
    number | null
  >(null);
  const [editingCriteriaValue, setEditingCriteriaValue] = useState("");

  const handleEditCriteria = (index: number) => {
    setEditingCriteriaIndex(index);
    setEditingCriteriaValue(formData.mandatoryCriteria[index]);
  };

  const handleSaveCriteria = () => {
    if (editingCriteriaValue.trim() && editingCriteriaIndex !== null) {
      setFormData((prev) => ({
        ...prev,
        mandatoryCriteria: prev.mandatoryCriteria.map((c, i) =>
          i === editingCriteriaIndex ? editingCriteriaValue.trim() : c
        ),
      }));
    }
    setEditingCriteriaIndex(null);
    setEditingCriteriaValue("");
  };

  // Edit state for soft skills tags
  const [editingSkillIndex, setEditingSkillIndex] = useState<number | null>(
    null
  );
  const [editingSkillValue, setEditingSkillValue] = useState("");

  const handleEditSkill = (index: number) => {
    setEditingSkillIndex(index);
    setEditingSkillValue(formData.softSkills[index]);
  };

  const handleSaveSkill = () => {
    if (editingSkillValue.trim() && editingSkillIndex !== null) {
      setFormData((prev) => ({
        ...prev,
        softSkills: prev.softSkills.map((s, i) =>
          i === editingSkillIndex ? editingSkillValue.trim() : s
        ),
      }));
    }
    setEditingSkillIndex(null);
    setEditingSkillValue("");
  };

  const handleSyncWithAI = () => {
    console.log("Syncing with AI! 🤖✨");
  };

  // Check if all required fields are filled
  const isFormValid =
    formData.title.trim() !== "" &&
    formData.description.trim() !== "" &&
    formData.deadline !== "" &&
    formData.qualifications.length > 0 &&
    formData.mandatoryCriteria.length > 0 &&
    formData.softSkills.length > 0;

  const handleSaveAsDraft = async () => {
    setError("");
    setSuccess(false);
    setLoading(true);

    const {
      title,
      description,
      qualifications,
      mandatoryCriteria,
      softSkills,
      deadline,
    } = formData;

    // For draft, only title is required
    if (!title.trim()) {
      setError("Job title is required to save as draft");
      setLoading(false);
      return;
    }

    try {
      const result = await createJob(
        title,
        description || "Draft - No description yet",
        qualifications,
        mandatoryCriteria,
        softSkills,
        deadline ? new Date(deadline) : null,
        "DRAFT" // Force status to DRAFT
      );

      if (result.success) {
        setSuccess(true);
        setSuccessMessage("Draft saved successfully! Redirecting...");
        setHasUnsavedChanges(false); // Clear unsaved changes flag
        // Reset form
        setFormData({
          title: "",
          description: "",
          qualifications: [],
          mandatoryCriteria: [],
          softSkills: [],
          status: "DRAFT",
          deadline: "",
        });
        // Redirect to jobs page after short delay
        setTimeout(() => {
          window.location.href = "/";
        }, 1500);
      } else {
        setError(result.message || "Failed to save draft");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);
    setLoading(true);

    const {
      title,
      description,
      qualifications,
      mandatoryCriteria,
      softSkills,
      status,
      deadline,
    } = formData;

    if (
      !title ||
      !description ||
      !qualifications.length ||
      !mandatoryCriteria.length ||
      !softSkills.length ||
      !deadline
    ) {
      setError("Please fill in all required fields");
      setLoading(false);
      return;
    }

    try {
      const result = await createJob(
        title,
        description,
        qualifications,
        mandatoryCriteria,
        softSkills,
        deadline ? new Date(deadline) : null,
        status
      );

      if (result.success) {
        setSuccess(true);
        setSuccessMessage("Job posted successfully! Redirecting...");
        // Reset form
        setFormData({
          title: "",
          description: "",
          qualifications: [],
          mandatoryCriteria: [],
          softSkills: [],
          status: "DRAFT",
          deadline: "",
        });
        // Redirect to jobs page after short delay
        setTimeout(() => {
          window.location.href = "/";
        }, 1500);
      } else {
        setError(result.message || "Failed to create job posting");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full flex flex-col gap-[1.5rem]">
      {/* Success/Error Messages */}
      {success && (
        <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200">
          <p className="text-[0.875rem] text-green-800 font-medium">
            ✓ {successMessage}
          </p>
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200">
          <p className="text-[0.875rem] text-red-800 font-medium">✗ {error}</p>
        </div>
      )}

      {/* job information form */}
      <div className="flex flex-col gap-[1rem]">
        <h3 className="text-[1.125rem] font-semibold">Job Information</h3>
        <div className="w-full flex flex-row gap-[0.5rem]">
          <Input
            label="Job Title"
            name="title"
            type="text"
            placeholder="Enter job title"
            isMandatory
            value={formData.title}
            onChange={handleInputChange}
            className="flex-1"
          />
          <Input
            label="Deadline"
            name="deadline"
            type="date"
            isMandatory
            value={formData.deadline}
            onChange={handleInputChange}
            className="flex-1"
          />
        </div>
        <span className="w-full flex flex-col items-end gap-[0.5rem]">
          <Input
            label="Job Description"
            name="description"
            variant="textarea"
            placeholder="Enter job description"
            className="w-full"
            isMandatory
            value={formData.description}
            onChange={handleInputChange}
            rows={6}
          />
          <Button
            variant="primary"
            type="button"
            onClick={handleGenerateAI}
            className="w-fit"
            rightIcon={<Sparkles className="w-4 h-4" />}
          >
            Generate with AI
          </Button>
        </span>
      </div>

      <div className="w-full flex flex-col xl:flex-row gap-[1rem] xl:gap-[1.5rem]">
        {/* job requirements form */}
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <div className="flex flex-row justify-between items-center">
            <div className="flex flex-col gap-[0.5rem]">
              <h3 className="text-[1.125rem] font-semibold">
                Job Requirements
              </h3>
              <p className="text-[0.875rem] text-gray-600">
                Define the core requirements for this position by entering them
                below. Once you've added your criteria, use the "Sync with AI"
                feature to automatically format and categorize them into smart
                tags. This structured data allows our system to precisely filter
                and rank candidates, ensuring you focus on the applicants who
                best match your specific needs.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-[0.5rem]">
            <label className="text-sm font-medium text-gray-700">
              Qualifications <span className="text-red-500">*</span>
            </label>

            {/* Qualifications List */}
            <div className="flex flex-col gap-[0.5rem]">
              {formData.qualifications.map((qual, index) => (
                <div
                  key={index}
                  className="flex items-center gap-[0.5rem] px-4 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {editingQualificationIndex === index ? (
                    <>
                      <input
                        type="text"
                        value={editingQualificationValue}
                        onChange={(e) =>
                          setEditingQualificationValue(e.target.value)
                        }
                        onKeyPress={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveQualification(index);
                          }
                        }}
                        className="flex-1 px-2 py-1 border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-[0.875rem]"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveQualification(index)}
                        className="p-2 hover:bg-green-50 rounded-lg transition-colors"
                      >
                        <Check className="w-4 h-4 text-green-600" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-[0.875rem]">{qual}</span>
                      <button
                        type="button"
                        onClick={() => handleEditQualification(index)}
                        className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        <Pencil className="w-4 h-4 text-gray-600" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveQualification(index)}
                        className="p-2 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>

            {/* Add Qualification Input */}
            <div className="flex gap-[0.5rem]">
              <input
                type="text"
                placeholder="Ex: Graduate of Bachelor of Science..."
                value={qualificationInput}
                onChange={(e) => setQualificationInput(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddQualification();
                  }
                }}
                className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
              <Button
                type="button"
                variant="primary"
                onClick={handleAddQualification}
                rightIcon={<Plus className="w-4 h-4" />}
              >
                Add
              </Button>
            </div>
            <Button
              variant="primary"
              type="button"
              onClick={handleSyncWithAI}
              className="w-full"
              rightIcon={<Sparkles className="w-4 h-4" />}
            >
              Sync With AI
            </Button>
          </div>
        </div>
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <div className="flex flex-col gap-[0.5rem]">
            <h3 className="text-[1.125rem] font-semibold">
              AI Screening Criteria
            </h3>
            <p className="text-[0.875rem] text-gray-600">
              Help your AI assistant find the right fit! Define the 'must-have'
              qualifications here. The AI will prioritize candidates who check
              every one of these boxes, ensuring you only spend time on
              applicants who meet your baseline requirements.
            </p>
          </div>
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.125rem]">
              <h4 className="text-sm font-medium text-gray-700">
                Mandatory Criteria <span className="text-red-500">*</span>
              </h4>
            </TableHeader>
            <TableBody>
              <div className="flex flex-col gap-[1rem]">
                {/* Tags Display */}
                <div className="flex flex-wrap gap-[0.5rem]">
                  {formData.mandatoryCriteria.map((criteria, index) =>
                    editingCriteriaIndex === index ? (
                      <div
                        key={index}
                        className="inline-flex items-center gap-[0.5rem]"
                      >
                        <input
                          type="text"
                          value={editingCriteriaValue}
                          onChange={(e) =>
                            setEditingCriteriaValue(e.target.value)
                          }
                          onKeyPress={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveCriteria();
                            }
                          }}
                          onBlur={handleSaveCriteria}
                          className="px-3 py-1.5 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          autoFocus
                        />
                      </div>
                    ) : (
                      <Tag
                        key={index}
                        onClick={() => handleEditCriteria(index)}
                        onRemove={() => handleRemoveMandatoryCriteria(index)}
                      >
                        {criteria}
                      </Tag>
                    )
                  )}
                </div>

                {/* Add Input */}
                <div className="flex gap-[0.5rem]">
                  <input
                    type="text"
                    placeholder="Ex: [Education] B.S. Medical Technology, [License] Registered Medical Technologist (RMT)..."
                    value={mandatoryCriteriaInput}
                    onChange={(e) => setMandatoryCriteriaInput(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddMandatoryCriteria();
                      }
                    }}
                    className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-sm"
                  />
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={handleAddMandatoryCriteria}
                    rightIcon={<Plus className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>
              </div>
            </TableBody>
          </TableContainer>
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.125rem]">
              <h4 className="text-sm font-medium text-gray-700">
                Soft Skill Tags (For more AI Analysis){" "}
                <span className="text-red-500">*</span>
              </h4>
            </TableHeader>
            <TableBody>
              <div className="flex flex-col gap-[1rem]">
                {/* Tags Display */}
                <div className="flex flex-wrap gap-[0.5rem]">
                  {formData.softSkills.map((skill, index) =>
                    editingSkillIndex === index ? (
                      <div
                        key={index}
                        className="inline-flex items-center gap-[0.5rem]"
                      >
                        <input
                          type="text"
                          value={editingSkillValue}
                          onChange={(e) => setEditingSkillValue(e.target.value)}
                          onKeyPress={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveSkill();
                            }
                          }}
                          onBlur={handleSaveSkill}
                          className="px-3 py-1.5 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          autoFocus
                        />
                      </div>
                    ) : (
                      <Tag
                        key={index}
                        onClick={() => handleEditSkill(index)}
                        onRemove={() => handleRemoveSoftSkill(index)}
                      >
                        {skill}
                      </Tag>
                    )
                  )}
                </div>

                {/* Add Input */}
                <div className="flex gap-[0.5rem]">
                  <input
                    type="text"
                    placeholder="Ex: [Skill] Computer Literate, [Trait] Attention to Detail..."
                    value={softSkillInput}
                    onChange={(e) => setSoftSkillInput(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSoftSkill();
                      }
                    }}
                    className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-sm"
                  />
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={handleAddSoftSkill}
                    rightIcon={<Plus className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>
              </div>
            </TableBody>
          </TableContainer>
        </div>
      </div>
      <Separator />
      <div className="flex flex-row gap-[1.5rem] justify-between items-center">
        <div className="flex flex-row gap-[1.5rem] items-start">
          <Switch
            checked={formData.status === "ACTIVE"}
            onChange={(checked) =>
              setFormData((prev) => ({
                ...prev,
                status: checked ? "ACTIVE" : "DRAFT",
              }))
            }
          />
          <div className="flex flex-col gap-0">
            <p className="text-[1rem] font-semibold">Set Status to "Open"</p>
            <p className="text-[0.875rem] text-gray-600">
              The job will be visible on the public job board and the AI will
              start screening resumes immediately
            </p>
          </div>
        </div>
        <div className="flex gap-[0.5rem]">
          <Button
            variant="outlined"
            type="button"
            onClick={handleSaveAsDraft}
            disabled={!formData.title.trim() || loading}
          >
            Save as Draft
          </Button>
          <Button
            variant="accent"
            type="submit"
            disabled={!isFormValid || loading}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Submit
          </Button>
        </div>
      </div>
    </form>
  );
}

import { getJobBySlug, updateJob } from "@/server/job";
import { useParams } from "next/navigation";

export function Qualifications() {
  // Keeping name as requested, though functionality is broader
  const params = useParams();
  const slug = params?.slug as string;

  const [job, setJob] = useState<any>(null);
  const [qualifications, setQualifications] = useState<string[]>([]);
  const [mandatoryCriteria, setMandatoryCriteria] = useState<string[]>([]);
  const [softSkills, setSoftSkills] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // const [isUpdating, setIsUpdating] = useState(false); // Can be used for global loading state

  // Fetch job data
  useEffect(() => {
    const fetchJob = async () => {
      if (!slug) return;
      try {
        const result = await getJobBySlug(slug);
        if (result.success && result.job) {
          setJob(result.job);
          setQualifications(result.job.qualifications || []);
          setMandatoryCriteria(result.job.mandatoryCriteria || []);
          setSoftSkills(result.job.softSkills || []);
        } else {
          setError(result.message || "Failed to load job");
        }
      } catch (err) {
        setError("An error occurred while loading");
      } finally {
        setLoading(false);
      }
    };

    fetchJob();
  }, [slug]);

  // Generic Update Handler
  const updateField = async (
    field: "qualifications" | "mandatoryCriteria" | "softSkills",
    newValue: string[]
  ) => {
    if (!job) return;
    try {
      // Optimistic update
      if (field === "qualifications") setQualifications(newValue);
      if (field === "mandatoryCriteria") setMandatoryCriteria(newValue);
      if (field === "softSkills") setSoftSkills(newValue);

      const result = await updateJob(job.id, {
        [field]: newValue,
      });

      if (!result.success) {
        // Revert on failure (simplified, ideally would re-fetch)
        setError(result.message || `Failed to update ${field}`);
      }
    } catch (err) {
      setError("Failed to save changes");
    }
  };

  // --- UI Helpers ---

  // Reusable List/Tag Editor Logic could be extracted, but keeping inline for simplicity/speed as requested
  const [editingId, setEditingId] = useState<string | null>(null); // format: "type-index"
  const [editValue, setEditValue] = useState("");
  const [addingType, setAddingType] = useState<string | null>(null); // "qualifications" | "mandatory" | "soft"
  const [addValue, setAddValue] = useState("");

  const handleStartEdit = (type: string, index: number, value: string) => {
    setEditingId(`${type}-${index}`);
    setEditValue(value);
  };

  const handleSaveEdit = async (
    type: "qualifications" | "mandatoryCriteria" | "softSkills",
    index: number
  ) => {
    if (!editValue.trim()) return;

    let list =
      type === "qualifications"
        ? qualifications
        : type === "mandatoryCriteria"
        ? mandatoryCriteria
        : softSkills;
    const newList = [...list];
    newList[index] = editValue.trim();

    await updateField(type, newList);
    setEditingId(null);
    setEditValue("");
  };

  const handleAddItem = async (
    type: "qualifications" | "mandatoryCriteria" | "softSkills"
  ) => {
    if (!addValue.trim()) {
      setAddingType(null);
      return;
    }

    let list =
      type === "qualifications"
        ? qualifications
        : type === "mandatoryCriteria"
        ? mandatoryCriteria
        : softSkills;
    const newList = [...list, addValue.trim()];

    await updateField(type, newList);
    setAddValue("");
    setAddingType(null);
  };

  const handleDeleteItem = async (
    type: "qualifications" | "mandatoryCriteria" | "softSkills",
    index: number
  ) => {
    let list =
      type === "qualifications"
        ? qualifications
        : type === "mandatoryCriteria"
        ? mandatoryCriteria
        : softSkills;
    const newList = list.filter((_, i) => i !== index);
    await updateField(type, newList);
  };

  if (loading)
    return (
      <div className="p-4">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  if (!job) return null;

  return (
    <div className="flex flex-col gap-6 w-full">
      <div className="flex flex-col xl:flex-row gap-6">
        {/* LEFT COLUMN: Qualifications List */}
        <div className="flex flex-col gap-[1rem] min-w-0">
          <div className="flex flex-row justify-between items-center">
            <h2 className="text-[1.5rem] font-bold">Qualifications</h2>
            <Button
              type="button"
              variant="primary"
              rightIcon={<Sparkles className="w-4 h-4" />}
            >
              Sync With AI
            </Button>
          </div>
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
            <div className="flex flex-row justify-between items-center px-4 py-3 border-b border-slate-100 bg-white">
              <span className="font-semibold text-[1rem]">Qualifications</span>
              <Button
                type="button"
                variant="ghost"
                rightIcon={<Plus className="w-4 h-4" />}
                iconOnly
                onClick={() => setAddingType("qualifications")}
              ></Button>
            </div>

            {addingType === "qualifications" && (
              <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 bg-slate-50">
                <Input
                  type="text"
                  value={addValue}
                  onChange={(e) => setAddValue(e.target.value)}
                  placeholder="Add qualification..."
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAddItem("qualifications")}
                    className="p-2 hover:bg-green-100 rounded text-green-600"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setAddingType(null)}
                    className="p-2 hover:bg-red-100 rounded text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col">
              {qualifications.map((qual, index) => {
                const isEditing = editingId === `qualifications-${index}`;
                return (
                  <div
                    key={index}
                    className="flex flex-row items-center justify-between gap-[1rem] px-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex gap-2 mr-2">
                        <input
                          type="text"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) =>
                            e.key === "Enter" &&
                            handleSaveEdit("qualifications", index)
                          }
                          className="flex-1 px-2 py-1 border border-blue-200 rounded bg-blue-50 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          autoFocus
                        />
                        <Button
                          onClick={() =>
                            handleSaveEdit("qualifications", index)
                          }
                          variant="ghost"
                          iconOnly
                          rightIcon={<Check className="w-4 h-4" />}
                          className="!bg-green-50"
                        />
                      </div>
                    ) : (
                      <span className="flex-1 text-[0.875rem] text-gray-700">
                        {qual}
                      </span>
                    )}

                    {!isEditing && (
                      <div className="flex items-center gap-2">
                        <Button
                          onClick={() =>
                            handleDeleteItem("qualifications", index)
                          }
                          variant="ghost"
                          iconOnly
                          rightIcon={
                            <Trash2 className="w-4 h-4 text-red-500" />
                          }
                          className="!bg-red-50"
                        />
                        <Button
                          onClick={() =>
                            handleStartEdit("qualifications", index, qual)
                          }
                          variant="ghost"
                          iconOnly
                          rightIcon={<Pencil className="w-4 h-4" />}
                        />
                        {/* <button
                          onClick={() =>
                            handleDeleteItem("qualifications", index)
                          }
                          className="w-8 h-8 flex items-center justify-center bg-red-50 hover:bg-red-100 rounded-md transition-colors text-red-500"
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </button>
                        <button
                          onClick={() =>
                            handleStartEdit("qualifications", index, qual)
                          }
                          className="w-8 h-8 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-md transition-colors text-gray-600"
                        >
                          <Pencil className="w-4 h-4" />
                        </button> */}
                      </div>
                    )}
                  </div>
                );
              })}
              {qualifications.length === 0 && !addingType && (
                <div className="p-6 text-center text-sm text-gray-400 italic">
                  No qualifications added.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: AI Screening Criteria */}
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          <h2 className="text-[1.5rem] font-bold">AI Screening Criteria</h2>

          {/* Mandatory Criteria */}
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
            <div className="flex flex-row justify-between items-center px-4 py-3 border-b border-slate-100 bg-white">
              <span className="font-semibold text-[1rem]">
                Mandatory Criteria
              </span>
              <Button
                onClick={() => setAddingType("mandatory")}
                variant="ghost"
                iconOnly
                rightIcon={<PlusIcon />}
              ></Button>
              {/* <button
                onClick={() => setAddingType("mandatory")}
                className="w-8 h-8 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
              >
                <Plus className="w-4 h-4 text-gray-600" />
              </button> */}
            </div>

            {addingType === "mandatory" && (
              <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 bg-slate-50">
                <input
                  type="text"
                  value={addValue}
                  onChange={(e) => setAddValue(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" && handleAddItem("mandatoryCriteria")
                  }
                  placeholder="Add criteria..."
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  autoFocus
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => handleAddItem("mandatoryCriteria")}
                    className="p-2 hover:bg-green-100 rounded text-green-600"
                  >
                    <Check className="w-4 h-4" />
                  </Button>
                  <Button
                    onClick={() => setAddingType(null)}
                    className="p-2 hover:bg-red-100 rounded text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            <div className="p-4 flex flex-wrap gap-2">
              {mandatoryCriteria.map((criteria, index) => {
                // Simple tag display for criteria as per screenshot
                return (
                  <div
                    key={index}
                    className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 text-sm text-gray-700 border border-slate-200"
                  >
                    {criteria}
                    <button
                      onClick={() =>
                        handleDeleteItem("mandatoryCriteria", index)
                      }
                      className="ml-2 p-0.5 hover:bg-slate-200 rounded-full text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
              {mandatoryCriteria.length === 0 && !addingType && (
                <div className="text-sm text-gray-400 italic">
                  No mandatory criteria added.
                </div>
              )}
            </div>
          </div>

          {/* Soft Skills */}
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
            <div className="flex flex-row justify-between items-center px-4 py-3 border-b border-slate-100 bg-white">
              <span className="font-semibold text-[1rem]">
                Soft Skill Tags (For more AI Analysis)
              </span>
              <button
                onClick={() => setAddingType("soft")}
                className="w-8 h-8 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
              >
                <Plus className="w-4 h-4 text-gray-600" />
              </button>
            </div>

            {addingType === "soft" && (
              <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 bg-slate-50">
                <input
                  type="text"
                  value={addValue}
                  onChange={(e) => setAddValue(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" && handleAddItem("softSkills")
                  }
                  placeholder="Add soft skill..."
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAddItem("softSkills")}
                    className="p-2 hover:bg-green-100 rounded text-green-600"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setAddingType(null)}
                    className="p-2 hover:bg-red-100 rounded text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="p-4 flex flex-wrap gap-2">
              {softSkills.map((skill, index) => {
                return (
                  <div
                    key={index}
                    className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 text-sm text-gray-700 border border-slate-200"
                  >
                    {skill}
                    <button
                      onClick={() => handleDeleteItem("softSkills", index)}
                      className="ml-2 p-0.5 hover:bg-slate-200 rounded-full text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
              {softSkills.length === 0 && !addingType && (
                <div className="text-sm text-gray-400 italic">
                  No soft skills added.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
