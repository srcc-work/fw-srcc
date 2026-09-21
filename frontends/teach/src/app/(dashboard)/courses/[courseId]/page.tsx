"use client";

import { useParams } from "next/navigation";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { CourseBuilder } from "./components/CourseBuilder";

export default function TeacherCourseDetailPage() {
    const { courseId } = useParams();
    const { session } = useTeacher();
    if (!session) return null;
    return (
        <PageTransition>
            <CourseBuilder courseId={courseId as string} token={session.access_token} />
        </PageTransition>
    );
}
