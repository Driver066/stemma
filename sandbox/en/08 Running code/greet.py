"""A small program that asks questions: run it, then type in the output panel below."""

name = input("What is your name? ")
age = int(input("How old are you? "))

print(f"Hello, {name}!")
print(f"In 10 years you will be {age + 10}.")

for i in range(1, 6):
    print(i, "squared is", i * i)
