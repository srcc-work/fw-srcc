"use client";
import ExamDetails from "@/modules/teacher/ExamDetails";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { useParams, useRouter } from "next/navigation";

export default function Page() {
    const { id } = useParams();
    const { session } = useTeacher();
    const router = useRouter();
    if (!session) return null;
    return (
        <ExamDetails
            examId={id as string}
            session={session}
            onBack={() => router.push("/exercises")}
        />
    );
}
