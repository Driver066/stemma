# Put the user's startup directory back before zsh looks for the other files.
if [[ -v STEMMA_ZDOTDIR ]]; then
  export ZDOTDIR="$STEMMA_ZDOTDIR"
  unset STEMMA_ZDOTDIR
else
  unset ZDOTDIR
fi
if [[ -r ${ZDOTDIR-$HOME}/.zshenv ]]; then . "${ZDOTDIR-$HOME}/.zshenv"; fi

# Run once, after .zprofile, .zshrc and .zlogin, so later PATH edits stick.
_stemma_tools() {
  export PATH="$STEMMA_TOOL_PATH${PATH:+:$PATH}"
  unset STEMMA_TOOL_PATH
  precmd_functions=(${precmd_functions:#_stemma_tools})
  unfunction _stemma_tools
}
precmd_functions+=(_stemma_tools)
