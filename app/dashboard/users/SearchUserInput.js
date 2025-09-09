import { Autocomplete, TextField } from "@mui/material";

export default function SearchUserInput({ value, onChange, options }) {
    return (
        <div className="mb-4 flex justify-end">
            <Autocomplete
                size="small"
                options={options}
                freeSolo
                value={value}
                onInputChange={(event, newInputValue) => onChange(newInputValue)}
                sx={{
                    width: 300,
                    backgroundColor: "#ffffff",
                    "& .MuiOutlinedInput-root": {
                        "&.Mui-focused fieldset": {
                            borderColor: "#1976d2",
                        },
                    },
                }}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        label="Search user"
                        variant="outlined"
                    />
                )}
            />
        </div>
    );
}
