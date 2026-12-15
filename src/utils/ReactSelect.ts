// reactSelectCustomStyles.ts
import {StylesConfig} from "react-select";
import {colors} from "@/configs/constants/ThemeColors";

// Define the custom styles for React Select with the color #007D88
export const reactSelectCustomStyles: StylesConfig = {
    container: (provided) => ({
        ...provided,
        flexGrow: 1
    }),
    // same border, corners, text and focus ring as .form-control / .form-select (ui-standard.scss)
    control: (provided, state) => ({
        ...provided,
        minHeight: 38,
        borderColor: state.isFocused ? colors.primary : "#d8d8d8",
        borderRadius: "0.375rem",
        boxShadow: state.isFocused ? `0 0 0 0.125rem rgba(${colors.primaryRgb}, 0.16)` : "none",
        "&:hover": {borderColor: state.isFocused ? colors.primary : "#c4c4c4"},
    }),
    valueContainer: (provided) => ({
        ...provided,
        padding: "2px 12px",
    }),
    placeholder: (provided) => ({
        ...provided,
        color: "#9e9e9e",
    }),
    option: (provided, state) => ({
        ...provided,
        backgroundColor: state.isSelected ? colors.primary : state.isFocused ? `rgba(${colors.primaryRgb}, 0.1)` : "#fff",
        color: state.isSelected ? "#fff" : "#262a2e",
        padding: "8px 12px",
    }),
    singleValue: (provided) => ({
        ...provided,
        color: "#262a2e",
    }),
    menu: (provided) => ({
        ...provided,
        backgroundColor: "#fff",
        borderRadius: "0.375rem",
        boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)",
        border: "1px solid #ebebeb",
    }),
    group: (provided: any) => ({
        ...provided,
        fontWeight: 'bold',
        backgroundColor: '#f7f7f7'
    }),
    menuPortal: (base) => ({ ...base, zIndex: 9999 })
};