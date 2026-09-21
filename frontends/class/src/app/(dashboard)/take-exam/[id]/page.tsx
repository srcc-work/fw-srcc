"use client";
import ExamTaker from "@/modules/student/ExamTaker";
import { useStudent } from "@/modules/student/StudentContext";
import { useParams, useRouter, useSearchParams } from "next/navigation";

export default function Page() {
    const { id } = useParams();
    const { session } = useStudent();
    const router = useRouter();
    const searchParams = useSearchParams();
    if (!session) return null;
    return (
        <ExamTaker
            examId={id as string}
            session={session}
            isReview={searchParams.get("review") === "1"}
            onExit={() => router.push("/exercises")}
        />
    );
}
