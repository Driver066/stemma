#include <iostream>
#include <vector>
int main(){std::vector<int> v{3,1,2};
for(int x:v){ if(x>1) {std::cout<<x<<"\n";} }
return 0;}
