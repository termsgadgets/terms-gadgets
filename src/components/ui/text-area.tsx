"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { cn } from "@/lib/utils";

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "border border-transparent bg-none text-[#444] rounded-md py-1.75 px-2.5 text-xs",
        active ? "bg-stone-800 text-white" : undefined,
      )}
      disabled={disabled || false}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export default function Textarea({
  value,
  onChange,
  placeholder,
  label,
  id,
  name,
}: {
  placeholder?: string;
  value: string;
  onChange: (html: string) => void;
  label?: string;
  id: string;
  name: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: false,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        HTMLAttributes: {
          rel: "noopener noreferrer",
          target: "_blank",
        },
      }),
      Placeholder.configure({
        placeholder: placeholder ?? "Write the article…",
      }),
    ],
    content: value || "",
    onUpdate: ({ editor: instance }) => {
      onChange(instance.isEmpty ? "" : instance.getHTML());
    },
  });

  function setLink() {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", previous || "https://");
    if (url === null) return;
    if (!url.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: url.trim() })
      .run();
  }

  return (
    <div className="flex flex-col gap-2">
      <label id={`${id}-label`} className="text-sm font-medium">
        {label}
      </label>
      <div className="bodyEditor border border-stone-200 rounded-xl overflow-hidden">
        <div
          className="flex flex-wrap gap-1 p-2.5 border border-stone-100 bg-background"
          role="toolbar"
          aria-label="Text formatting"
        >
          <ToolbarButton
            label="Paragraph"
            active={editor?.isActive("paragraph")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().setParagraph().run()}
          />
          <ToolbarButton
            label="Heading"
            active={editor?.isActive("heading", { level: 2 })}
            disabled={!editor}
            onClick={() =>
              editor?.chain().focus().toggleHeading({ level: 2 }).run()
            }
          />
          <ToolbarButton
            label="Subhead"
            active={editor?.isActive("heading", { level: 3 })}
            disabled={!editor}
            onClick={() =>
              editor?.chain().focus().toggleHeading({ level: 3 }).run()
            }
          />
          <span className="toolbarRule" />
          <ToolbarButton
            label="Bold"
            active={editor?.isActive("bold")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          />
          <ToolbarButton
            label="Italic"
            active={editor?.isActive("italic")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          />
          <ToolbarButton
            label="Underline"
            active={editor?.isActive("underline")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          />
          <span className="toolbarRule" />
          <ToolbarButton
            label="Quote"
            active={editor?.isActive("blockquote")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          />
          <ToolbarButton
            label="Bullets"
            active={editor?.isActive("bulletList")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          />
          <ToolbarButton
            label="Numbers"
            active={editor?.isActive("orderedList")}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          />
          <ToolbarButton
            label="Link"
            active={editor?.isActive("link")}
            disabled={!editor}
            onClick={setLink}
          />
          <span className="toolbarRule" />
          <ToolbarButton
            label="Undo"
            disabled={!editor?.can()?.undo()}
            onClick={() => editor?.chain().focus().undo().run()}
          />
          <ToolbarButton
            label="Redo"
            disabled={!editor?.can()?.redo()}
            onClick={() => editor?.chain().focus().redo().run()}
          />
        </div>
        <EditorContent editor={editor} id={id} aria-labelledby={`${id}-label`} />
      </div>
      {/* The editor isn't a form control; this carries its HTML in the submitted FormData. */}
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
