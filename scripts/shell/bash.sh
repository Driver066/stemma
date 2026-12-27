# Bash ignores --rcfile with -l. Read its login files in the usual order.
if [[ -r /etc/profile ]]; then . /etc/profile; fi
if [[ -r ~/.bash_profile ]]; then . ~/.bash_profile
elif [[ -r ~/.bash_login ]]; then . ~/.bash_login
elif [[ -r ~/.profile ]]; then . ~/.profile
fi

export PATH="$STEMMA_TOOL_PATH${PATH:+:$PATH}"
unset STEMMA_TOOL_PATH
