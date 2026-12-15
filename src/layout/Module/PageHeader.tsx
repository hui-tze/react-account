import {createContext, ReactNode, useContext, useEffect} from "react";
import {createPortal} from "react-dom";

/**
 * The module header bar is every screen's title area: the breadcrumb names the page, a muted
 * line under it describes it, and page-level buttons ("New …", Print, links to related screens)
 * sit on the right. Pages fill them with <PageHeader>; nothing else draws a page title.
 */
export type PageHeaderSlots = {
    description: HTMLElement | null,
    actions: HTMLElement | null,
    setTitle: (title: string | null) => void,
};

export const PageHeaderSlotsContext = createContext<PageHeaderSlots>({description: null, actions: null, setTitle: () => undefined});

export type PageHeaderProps = {
    // replaces the last breadcrumb item, e.g. a record's name instead of "View"
    title?: string | null,
    // one short sentence under the breadcrumb; replaces the route / settings-menu default
    description?: ReactNode,
    // page-level buttons, shown right of the breadcrumb (use size="sm")
    actions?: ReactNode,
};

export function PageHeader({title, description, actions}: PageHeaderProps) {
    const slots = useContext(PageHeaderSlotsContext);
    const {setTitle} = slots;

    useEffect(() => {
        if (!title) return;
        setTitle(title);
        return () => setTitle(null);
    }, [title, setTitle]);

    return (
        <>
            {description && slots.description && createPortal(description, slots.description)}
            {actions && slots.actions && createPortal(actions, slots.actions)}
        </>
    );
}
