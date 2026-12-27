# Interactive POSIX shells read ENV after the login profile.
export PATH="$STEMMA_TOOL_PATH${PATH:+:$PATH}"
unset ENV STEMMA_TOOL_PATH
