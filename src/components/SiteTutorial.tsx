import { useEffect, useRef } from "react";
import "./SiteTutorial.css";

export interface TutorialStep {
    title: string;
    instruction: string;
    control: string;
}

interface SiteTutorialProps {
    step: TutorialStep;
    stepNumber: number;
    stepCount: number;
    onBack?: () => void;
    onNext?: () => void;
    onClose: () => void;
}

export function SiteTutorial({
    step,
    stepNumber,
    stepCount,
    onBack,
    onNext,
    onClose,
}: SiteTutorialProps) {
    const heading = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        heading.current?.focus();
    }, []);

    return (
        <aside
            id="site-tutorial"
            className="site-tutorial"
            aria-label="SemPlan tutorial"
            onKeyDown={(event) => {
                if (event.key === "Escape") onClose();
            }}
        >
            <header className="tutorial-header">
                <span className="tutorial-label">SemPlan tutorial</span>
                <span className="tutorial-step-count" id="tutorial-step-count">
                    Step {stepNumber} of {stepCount}
                </span>
                <button
                    type="button"
                    className="tutorial-close"
                    aria-label="Close tutorial"
                    onClick={onClose}
                >
                    ×
                </button>
            </header>
            <progress
                className="tutorial-progress"
                aria-label="Tutorial progress"
                value={stepNumber}
                max={stepCount}
            />
            <h2
                ref={heading}
                tabIndex={-1}
                aria-describedby="tutorial-step-count"
            >
                {step.title}
            </h2>
            <p>{step.instruction}</p>
            <div className="tutorial-actions">
                <button
                    type="button"
                    className="tutorial-find"
                    onClick={() =>
                        document
                            .querySelector<HTMLElement>(
                                "[data-tutorial-target]",
                            )
                            ?.focus()
                    }
                >
                    Find {step.control} <span aria-hidden="true">↗</span>
                </button>
                <div className="tutorial-navigation">
                    {onBack && (
                        <button type="button" onClick={onBack}>
                            Back
                        </button>
                    )}
                    <button
                        type="button"
                        className="tutorial-next"
                        onClick={onNext ?? onClose}
                    >
                        {onNext ? "Next" : "Finish"}
                    </button>
                </div>
            </div>
        </aside>
    );
}
