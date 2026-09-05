import React from "react";
import { Button, Text, Stack, ThemeIcon } from "@mantine/core";
import { IconAlertTriangle, IconRefresh } from "@tabler/icons-react";

export interface ApiErrorStateProps {
    title?: string;
    message?: string;
    onRetry?: () => void;
}

export function ApiErrorState({
    title = "Something went wrong",
    message = "We couldn't connect to the server or fetch the data. Please check your internet connection and try again.",
    onRetry,
}: ApiErrorStateProps) {
    return (
        <div style={{ padding: "40px 20px", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 250, width: "100%" }}>
            <Stack align="center" gap="md" style={{ maxWidth: 400, textAlign: "center" }}>
                <ThemeIcon size={64} radius="100%" color="red" variant="light">
                    <IconAlertTriangle size={32} />
                </ThemeIcon>
                
                <div>
                    <Text size="lg" fw={600} mb={4} className="text-slate-900 dark:text-white">
                        {title}
                    </Text>
                    <Text size="sm" c="dimmed">
                        {message}
                    </Text>
                </div>

                {onRetry && (
                    <Button 
                        leftSection={<IconRefresh size={16} />} 
                        variant="light" 
                        color="red"
                        onClick={onRetry}
                        mt="xs"
                        radius="md"
                    >
                        Try Again
                    </Button>
                )}
            </Stack>
        </div>
    );
}
