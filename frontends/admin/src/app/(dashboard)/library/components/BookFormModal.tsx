"use client";
import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, NumberInput } from "@/components/ui/FormFields";
import { Upload1 } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

export interface LibraryBook {
    id: string;
    title: string;
    author: string | null;
    isbn: string | null;
    category: string | null;
    totalCopies: number;
    availableCopies: number;
    coverImageUrl: string | null;
}

export function BookFormModal({
    token,
    book,
    onClose,
    onSaved,
}: {
    token: string;
    book: LibraryBook | null;
    onClose: () => void;
    onSaved: () => void;
}) {
    const notifications = useNotifications();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [title, setTitle] = useState(book?.title || "");
    const [author, setAuthor] = useState(book?.author || "");
    const [isbn, setIsbn] = useState(book?.isbn || "");
    const [category, setCategory] = useState(book?.category || "");
    const [totalCopies, setTotalCopies] = useState<number | "">(book?.totalCopies ?? 1);
    const [coverPath, setCoverPath] = useState<string | null>(null);
    const [coverPreview, setCoverPreview] = useState<string | null>(book?.coverImageUrl || null);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const isEdit = !!book;
    const canSubmit = title.trim().length > 0 && totalCopies !== "" && Number(totalCopies) >= 1;

    const uploadCover = async (file: File | null) => {
        if (!file) return;
        setUploading(true);
        try {
            const urlData = await apiFetch("/admin/library/upload-cover-url", token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload cover image");
            setCoverPath(urlData.path);
            setCoverPreview(URL.createObjectURL(file));
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to upload cover." });
        } finally {
            setUploading(false);
        }
    };

    const submit = async () => {
        if (!canSubmit) return;
        setSaving(true);
        try {
            const payload = {
                title: title.trim(),
                author: author.trim() || undefined,
                isbn: isbn.trim() || undefined,
                category: category.trim() || undefined,
                totalCopies: Number(totalCopies),
                ...(coverPath ? { coverImagePath: coverPath } : {}),
            };
            const res = isEdit
                ? await apiFetch(`/admin/library/books/${book!.id}`, token, { method: "PATCH", body: JSON.stringify(payload) })
                : await apiFetch("/admin/library/books", token, { method: "POST", body: JSON.stringify(payload) });
            if (!res.success) throw new Error(res.error || "Failed to save book");
            notifications.show({ color: "teal", message: isEdit ? "Book updated." : "Book added to catalog." });
            onSaved();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to save book." });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened onClose={onClose} title={isEdit ? "Edit book" : "Add book"} size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <div
                        className="w-16 h-20 rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: c.surface, border: `1px solid ${c.border}` }}
                    >
                        {coverPreview ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={coverPreview} alt="" className="w-full h-full object-cover" />
                        ) : (
                            <Upload1 size={18} className="text-slate-400" />
                        )}
                    </div>
                    <div>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => uploadCover(e.target.files?.[0] || null)}
                        />
                        <Button variant="outline" size="xs" loading={uploading} leftSection={<Upload1 size={14} />} onClick={() => fileInputRef.current?.click()}>
                            {coverPreview ? "Replace cover" : "Upload cover"}
                        </Button>
                    </div>
                </div>
                <TextInput label="Title" required value={title} onChange={setTitle} placeholder="Book title" />
                <TextInput label="Author" value={author} onChange={setAuthor} placeholder="Author name" />
                <div className="grid grid-cols-2 gap-3">
                    <TextInput label="ISBN" value={isbn} onChange={setIsbn} placeholder="Optional" />
                    <TextInput label="Category" value={category} onChange={setCategory} placeholder="e.g. Accounts" />
                </div>
                <NumberInput label="Total copies" required min={1} value={totalCopies} onChange={setTotalCopies} />
                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" color="gray" onClick={onClose}>Cancel</Button>
                    <Button loading={saving} disabled={!canSubmit} onClick={submit}>{isEdit ? "Save changes" : "Add book"}</Button>
                </div>
            </div>
        </Modal>
    );
}
